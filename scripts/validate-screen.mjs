#!/usr/bin/env node
/**
 * Maestro Screen Builder — Deterministic Screen Validator
 *
 * Uses the exact naming & path functions from builder-ids.mjs (mirrored from
 * ~/Documents/GitHub/builder) to catch every issue that breaks Builder Load/Save:
 * - >1 component per column (col.components.length > 1)
 * - Orphan components (not reachable from page.json -> layout.rows / modals)
 * - Duplicate componentIds or invalid componentId/componentName/.tsx mismatches
 * - Missing _components/<ComponentType>_<componentId>.tsx files
 * - Extra/untracked .tsx files in _components/ that removeFilesExclude will delete
 * - Unknown componentType (verified against ~/Documents/GitHub/builder when present)
 * - Missing/wrong `nested` or `children` on container components
 * - Cross-screen PageContext imports inside _components/*.tsx
 * - Desync between query.json <-> page.json.queries and mutation.json <-> page.json.mutations
 * - Missing validateParams: true on queries with optional params
 * - Missing expected BaseAction function names in query.ts / mutation.ts
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  actionSuffixes,
  getComponentFileName,
  getComponentName,
  getFunctionName,
  getImportPath,
  getLocalStorageClearSnippet,
} from './builder-ids.mjs';

const WRAPPER_CONTAINERS = new Set(['Form', 'Card', 'Grid', 'Modal', 'Space', 'FormList']);
const ITEMS_CONTAINERS = new Set(['Tabs', 'Collapse']);
const HEX_16_RE = /^[0-9a-f]{16}$/;
const SAFE_ID_RE = /^[A-Za-z0-9]+$/;

function readJsonSafe(filePath, errors, required = false) {
  if (!fs.existsSync(filePath)) {
    if (required) errors.push(`Missing required file: ${path.basename(filePath)}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${path.basename(filePath)}: ${err.message}`);
    return null;
  }
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Optionally loads known widget keys from ~/Documents/GitHub/builder/src/maestro/widgets/
 * so unknown componentTypes are caught before PageDraft crashes on schema[componentType].
 */
function loadBuilderWidgetKeys(builderRoot) {
  const widgetsDir = path.join(builderRoot, 'src', 'maestro', 'widgets');
  if (!fs.existsSync(widgetsDir)) return null;

  const keys = new Set(['Children', 'RawHtml']);
  try {
    const entries = fs.readdirSync(widgetsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const schemaFile = path.join(widgetsDir, entry.name, 'schema.ts');
      if (!fs.existsSync(schemaFile)) continue;
      const src = fs.readFileSync(schemaFile, 'utf8');
      // Match top-level widget keys like `  Input: {` or `  DatePicker: {`
      const matches = src.matchAll(/^  ([A-Z][A-Za-z0-9_]*)\s*:\s*\{/gm);
      for (const m of matches) keys.add(m[1]);
    }
    return keys.size > 2 ? keys : null;
  } catch {
    return null;
  }
}

function validateScreen(screenDir, builderRoot) {
  const errors = [];
  const warnings = [];

  if (!fs.existsSync(screenDir)) {
    return {
      ok: false,
      screenDir,
      errors: [`Directory does not exist: ${screenDir}`],
      warnings,
    };
  }

  const page = readJsonSafe(path.join(screenDir, 'page.json'), errors, true);
  const comps = readJsonSafe(path.join(screenDir, 'components.json'), errors, true);
  const queryJson = readJsonSafe(path.join(screenDir, 'query.json'), errors, false);
  const mutationJson = readJsonSafe(path.join(screenDir, 'mutation.json'), errors, false);

  if (!page || !Array.isArray(comps)) {
    if (comps !== null && !Array.isArray(comps)) {
      errors.push('components.json must be a JSON array.');
    }
    return { ok: false, screenDir, errors, warnings };
  }

  // 1. Index components & check duplicate IDs + componentType/componentId/componentName rules
  const byId = {};
  const widgetKeys = loadBuilderWidgetKeys(builderRoot);

  for (const comp of comps) {
    const id = comp?.componentId;
    const type = comp?.componentType;
    if (!id) {
      errors.push(`Component missing componentId: ${JSON.stringify(comp).slice(0, 120)}`);
      continue;
    }
    if (!type) {
      errors.push(`Component ${id} is missing componentType.`);
      continue;
    }
    if (byId[id]) {
      errors.push(`Duplicate componentId in components.json: ${id}`);
    }
    byId[id] = comp;

    if (!SAFE_ID_RE.test(id)) {
      errors.push(
        `Invalid componentId "${id}" on ${type}: must not contain dashes or special chars (use builder-ids.mjs -> crypto.randomBytes(8).toString('hex')).`
      );
    } else if (!HEX_16_RE.test(id)) {
      warnings.push(
        `Non-standard componentId "${id}" on ${type}: Builder generates 16 lowercase hex chars via crypto.randomBytes(8).toString('hex').`
      );
    }

    const expectedName = getComponentName(type, id);
    if (comp.componentName && comp.componentName !== expectedName) {
      errors.push(
        `componentName mismatch on ${id}: found "${comp.componentName}", Builder expects "${expectedName}".`
      );
    }

    if (widgetKeys && !widgetKeys.has(type)) {
      errors.push(
        `Unknown componentType "${type}" on ${id}: not found in ~/Documents/GitHub/builder widget schemas.`
      );
    }

    // Container nested/children checks
    if (WRAPPER_CONTAINERS.has(type)) {
      if (comp.nested !== 'wrapper' && comp.nested !== 'direct') {
        warnings.push(`Container ${expectedName} should declare "nested": "wrapper" (or "direct").`);
      }
      if (!comp.children || !Array.isArray(comp.children.cols)) {
        warnings.push(`Container ${expectedName} is missing a valid "children.cols" object.`);
      }
    }
    if (ITEMS_CONTAINERS.has(type) && comp.nested !== 'items') {
      warnings.push(`Container ${expectedName} should declare "nested": "items".`);
    }
  }

  // 2. Walk layout tree (1 comp per col + reachability / zero orphans)
  const visited = new Set();

  function walkRows(rows, contextLabel) {
    for (const r of rows || []) {
      for (const col of r.cols || []) {
        const list = col.components || [];
        if (list.length > 1) {
          errors.push(
            `Column ${col.colId || '(no colId)'} in ${contextLabel} has ${list.length} components (Builder only reads col.components[0]).`
          );
        }
        for (const id of list) {
          if (!byId[id]) {
            errors.push(`Referenced componentId "${id}" in ${contextLabel} not found in components.json.`);
            continue;
          }
          if (visited.has(id)) continue;
          visited.add(id);

          const comp = byId[id];
          if (comp.children) {
            walkRows([comp.children], `${comp.componentType}_${id}.children`);
          }
          if (comp.nested === 'items' && Array.isArray(comp.property?.items)) {
            for (const item of comp.property.items) {
              if (Array.isArray(item.rows)) {
                walkRows(item.rows, `${comp.componentType}_${id}.property.items`);
              }
            }
          }
        }
      }
    }
  }

  walkRows(page.layout?.rows, 'page.layout.rows');

  for (const modalId of page.modals || []) {
    if (!byId[modalId]) {
      errors.push(`Modal "${modalId}" in page.json.modals not found in components.json.`);
      continue;
    }
    visited.add(modalId);
    if (byId[modalId].children) {
      walkRows([byId[modalId].children], `Modal_${modalId}.children`);
    }
  }

  const orphans = comps.filter((c) => !visited.has(c.componentId)).map((c) => `${c.componentType}_${c.componentId}`);
  if (orphans.length) {
    errors.push(`Orphan components (Builder will purge on save): ${orphans.join(', ')}`);
  }

  // 3. Check _components/*.tsx matches (missing & stray files that removeFilesExclude deletes)
  const compDir = path.join(screenDir, '_components');
  const expectedFiles = new Set(comps.map((c) => getComponentFileName(c.componentType, c.componentId)));
  const missingTsx = [];
  const strayTsx = [];

  if (!fs.existsSync(compDir)) {
    if (comps.length > 0) errors.push('Missing _components/ directory.');
  } else {
    for (const fileName of expectedFiles) {
      if (!fs.existsSync(path.join(compDir, fileName))) {
        missingTsx.push(fileName);
      }
    }
    for (const entry of fs.readdirSync(compDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.tsx') && !expectedFiles.has(entry.name)) {
        strayTsx.push(entry.name);
      }
    }
  }

  if (missingTsx.length) {
    errors.push(`Missing .tsx files in _components/: ${missingTsx.join(', ')}`);
  }
  if (strayTsx.length) {
    errors.push(
      `Untracked .tsx files in _components/ (Builder removeFilesExclude will delete them on Save): ${strayTsx.join(', ')}`
    );
  }

  // 4. Cross-screen PageContext import check
  const expectedImportPath = getImportPath({
    output: page.output,
    alias: page.alias,
    isCorePage: Boolean(page.isCorePage),
    isEdit: Boolean(page.isEdit),
  });
  const badPageContextImports = [];

  if (fs.existsSync(compDir)) {
    for (const fileName of expectedFiles) {
      const fullPath = path.join(compDir, fileName);
      if (!fs.existsSync(fullPath)) continue;
      const content = fs.readFileSync(fullPath, 'utf8');
      const m = content.match(/from\s+['"]([^'"]*\/PageContext)['"]/);
      if (m) {
        const imp = m[1];
        const allowed = new Set([
          '../PageContext',
          `${expectedImportPath}/PageContext`,
          `${expectedImportPath.replace(/\/+/g, '/')}/PageContext`,
        ]);
        const normalizedImp = imp.replace(/\/+/g, '/');
        const normalizedExpected = `${expectedImportPath}/PageContext`.replace(/\/+/g, '/');
        if (!allowed.has(imp) && normalizedImp !== normalizedExpected) {
          badPageContextImports.push(`${fileName} -> "${imp}" (expected "${expectedImportPath}/PageContext" or "../PageContext")`);
        }
      }
    }
  }
  if (badPageContextImports.length) {
    errors.push(`Wrong PageContext imports: ${badPageContextImports.join('; ')}`);
  }

  // 5. query.json <-> page.json.queries & mutation.json <-> page.json.mutations sync
  const pageQueries = page.queries || [];
  const pageMutations = page.mutations || [];

  if (queryJson !== null) {
    if (stableStringify(queryJson) !== stableStringify(pageQueries)) {
      errors.push('query.json does not match page.json -> queries.');
    }
  } else if (pageQueries.length > 0) {
    warnings.push('page.json has queries but query.json file is missing.');
  }

  if (mutationJson !== null) {
    if (stableStringify(mutationJson) !== stableStringify(pageMutations)) {
      errors.push('mutation.json does not match page.json -> mutations.');
    }
  } else if (pageMutations.length > 0) {
    warnings.push('page.json has mutations but mutation.json file is missing.');
  }

  // 6. validateParams check on queries with optional params
  for (const q of pageQueries) {
    const hasOptional = (q.params || []).some((p) => !p.required);
    if (hasOptional && q.validateParams !== true) {
      warnings.push(
        `Query "${q.url}" has optional params but validateParams is not true (recommended: "validateParams": true).`
      );
    }
  }

  // 7. Verify expected BaseAction function names appear in query.ts / mutation.ts
  const queryTsPath = path.join(screenDir, 'query.ts');
  if (pageQueries.length > 0 && fs.existsSync(queryTsPath)) {
    const queryTs = fs.readFileSync(queryTsPath, 'utf8');
    const suffixes = actionSuffixes(pageQueries);
    pageQueries.forEach((q, idx) => {
      if (suffixes[idx] === null || !q.url) return;
      const fnName = getFunctionName(q.url) + suffixes[idx];
      if (!queryTs.includes(fnName)) {
        warnings.push(`query.ts does not define expected Builder function "${fnName}" for "${q.url}".`);
      }
    });
  }

  const mutationTsPath = path.join(screenDir, 'mutation.ts');
  if (pageMutations.length > 0 && fs.existsSync(mutationTsPath)) {
    const mutationTs = fs.readFileSync(mutationTsPath, 'utf8');
    const suffixes = actionSuffixes(pageMutations);
    pageMutations.forEach((m, idx) => {
      if (suffixes[idx] === null || !m.url) return;
      const fnName = getFunctionName(m.url) + suffixes[idx];
      if (!mutationTs.includes(fnName)) {
        warnings.push(`mutation.ts does not define expected Builder function "${fnName}" for "${m.url}".`);
      }
    });
  }

  return {
    ok: errors.length === 0,
    screenDir,
    pageId: page.pageId || null,
    expectedImportPath,
    builderSchemaChecked: Boolean(widgetKeys),
    stats: {
      totalComponents: comps.length,
      visitedCount: visited.size,
      orphansCount: orphans.length,
      missingTsxCount: missingTsx.length,
      strayTsxCount: strayTsx.length,
    },
    errors,
    warnings,
    localStorageClear: page.pageId ? getLocalStorageClearSnippet(page.pageId) : null,
  };
}

// --- CLI ---
const args = process.argv.slice(2);
const targetDir = args.find((a) => !a.startsWith('--'));
const builderArgIdx = args.indexOf('--builder');
const builderRoot =
  builderArgIdx !== -1 && args[builderArgIdx + 1]
    ? path.resolve(args[builderArgIdx + 1])
    : path.join(os.homedir(), 'Documents', 'GitHub', 'builder');

if (!targetDir || args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node validate-screen.mjs <screenDir> [--builder <builderRepoPath>]');
  process.exit(targetDir ? 0 : 1);
}

const report = validateScreen(path.resolve(targetDir), builderRoot);
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
