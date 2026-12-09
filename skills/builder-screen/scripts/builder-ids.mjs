#!/usr/bin/env node
/**
 * Maestro Screen Builder — Deterministic ID, Component Filename & Action Name Generator
 *
 * Exact implementations mirrored from ~/Documents/GitHub/builder:
 * - getUniqueId()       : src/maestro/lib/current/current.ts
 * - getComponentName()  : src/maestro/dispatcher/archetype/BaseComponent.ts & PageDraft.ts
 * - toCamelCase()       : src/maestro/lib/helper.ts
 * - BaseAction methods  : src/maestro/dispatcher/archetype/BaseAction.ts
 * - getPageUrl()        : src/maestro/lib/current/current.ts
 * - getImportPath()     : src/maestro/dispatcher/archetype/PageDraft.ts
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// --- Exact Builder functions ---

export function getUniqueId() {
  return crypto.randomBytes(8).toString('hex');
}

export function getPageId() {
  return crypto.randomUUID();
}

export function getRowId() {
  return `${crypto.randomUUID()}row`;
}

export function getColId(isFirst = false) {
  return isFirst ? crypto.randomUUID() : `${crypto.randomUUID()}col`;
}

export function getEventId() {
  return crypto.randomUUID();
}

export function getComponentName(componentType, componentId) {
  const compId = String(componentId).replace(/-/g, '');
  return `${componentType}_${compId}`;
}

export function getComponentFileName(componentType, componentId) {
  return `${getComponentName(componentType, componentId)}.tsx`;
}

function _toCamelCase(value) {
  const words = String(value).split(/[\s\-_()]+/).filter(Boolean);
  if (!words.length) return '';

  const [first, ...rest] = words;
  const head = first.charAt(0).toLowerCase() + first.slice(1);
  const tail = rest.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('');
  return head + tail;
}

export function toCamelCase(value) {
  if (typeof value === 'string') {
    return _toCamelCase(value);
  }
  return _toCamelCase(value.join(' '));
}

export function getVariableName(url, prefix = 'result') {
  if (!url) return undefined;
  const cleanUrl = url.replace('api/v1', '');
  const urlParts = cleanUrl.split(/[\/\?\=\&]+/);
  return toCamelCase([prefix, ...urlParts].join(' '));
}

export function getFunctionName(url, prefix = 'fetch') {
  if (!url) return undefined;
  const cleanUrl = url.replace('api/v1', '');
  const urlParts = cleanUrl.split(/[\/\?\=\&]+/);
  return toCamelCase([prefix, ...urlParts].join(' '));
}

export function actionSuffixes(actions = []) {
  const key = (action) =>
    JSON.stringify([
      (action.method || '').toLowerCase(),
      (action.params || []).map((param) => [
        param.name,
        param.source?.scope ?? null,
        param.source?.name ?? null,
      ]),
    ]);

  const taken = new Set(
    actions.filter((action) => action?.url).map((action) => getFunctionName(action.url))
  );
  const seen = [];

  return actions.map((action) => {
    if (!action?.url) return '';
    const actionKey = key(action);
    const sameUrl = seen.filter((item) => item.url === action.url);
    const same = sameUrl.find((item) => item.key === actionKey);
    if (same) return null;

    let suffix = '';
    if (sameUrl.length) {
      const base = getFunctionName(action.url);
      const words = (action.params || [])
        .map((param) => String(param.name || '').replace(/[^A-Za-z0-9_$]/g, ''))
        .filter(Boolean)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1));
      suffix = words.length ? 'By' + words.join('') : '';
      for (let n = 2; !suffix || taken.has(base + suffix); n++) {
        suffix = (words.length ? 'By' + words.join('') : '') + n;
      }
      taken.add(base + suffix);
    }
    seen.push({ url: action.url, key: actionKey, suffix });
    return suffix;
  });
}

export function getPageTemplate(output) {
  return output ? String(output).toLowerCase() : '(dashboard)';
}

export function getImportPath({ output, alias, isCorePage = false, isEdit = false }) {
  return [
    isCorePage ? '@core' : '@app',
    getPageTemplate(output),
    alias || 'sample',
    isEdit ? 'edit/' : '',
  ]
    .filter(Boolean)
    .join('/');
}

export function getComponentPath({ output, alias, isCorePage = false, isEdit = false }) {
  return [
    isCorePage ? '@core' : '@app',
    getPageTemplate(output),
    alias || 'sample',
    isEdit ? 'edit/' : '',
    '_components',
  ]
    .filter(Boolean)
    .join('/');
}

export function getPageUrl({ output, template, templateLayout, alias, isEdit = false }) {
  if (output) {
    const urlByOutput = output
      .split('/')
      .filter((item) => !(!item || item.startsWith('(')))
      .join('/');
    if (!urlByOutput) return alias || '';
    return [urlByOutput, alias].filter(Boolean).join('/');
  }
  const _template = (template || templateLayout || '')
    .split('/')
    .filter((item) => !(!item || item.startsWith('(')))
    .join('/');
  const urlParts = [''];
  if (_template) urlParts.push(_template);
  urlParts.push(alias || '');
  if (isEdit) urlParts.push('/edit');
  return urlParts.join('/');
}

export function getLocalStorageClearSnippet(pageId) {
  return `['', 'components_', 'mutation_', 'query_'].forEach(p => localStorage.removeItem(p + '${pageId}'));`;
}

// --- CLI ---

function printUsage() {
  console.log(`Usage:
  node builder-ids.mjs page
  node builder-ids.mjs comp <ComponentType> [count=1]
  node builder-ids.mjs modal
  node builder-ids.mjs row [cols=1]
  node builder-ids.mjs action <url> [url2 ...]
  node builder-ids.mjs action-json <path/to/query-or-mutation.json>
  node builder-ids.mjs paths <output> <alias> [--core] [--edit]`);
}

function runCli(argv) {
  const [cmd, ...args] = argv;
  if (!cmd || cmd === '--help' || cmd === '-h') {
    printUsage();
    process.exit(0);
  }

  switch (cmd) {
    case 'page': {
      const pageId = getPageId();
      console.log(
        JSON.stringify(
          {
            pageId,
            rowId: getRowId(),
            colId: getColId(true),
            localStorageClear: getLocalStorageClearSnippet(pageId),
          },
          null,
          2
        )
      );
      break;
    }

    case 'comp': {
      const [componentType, countStr = '1'] = args;
      if (!componentType) {
        console.error('Error: <ComponentType> is required (e.g., Input, Form, Card, Grid, Steps).');
        process.exit(1);
      }
      const count = Math.max(1, Number.parseInt(countStr, 10) || 1);
      const items = Array.from({ length: count }, () => {
        const componentId = getUniqueId();
        return {
          componentType,
          componentId,
          componentName: getComponentName(componentType, componentId),
          fileName: getComponentFileName(componentType, componentId),
          colId: getColId(false),
        };
      });
      console.log(JSON.stringify(count === 1 ? items[0] : items, null, 2));
      break;
    }

    case 'modal': {
      const componentId = getUniqueId();
      console.log(
        JSON.stringify(
          {
            componentType: 'Modal',
            componentId,
            componentName: getComponentName('Modal', componentId),
            fileName: getComponentFileName('Modal', componentId),
            childrenRowId: getRowId(),
            childrenColId: getColId(true),
          },
          null,
          2
        )
      );
      break;
    }

    case 'row': {
      const colsCount = Math.max(1, Number.parseInt(args[0] || '1', 10) || 1);
      console.log(
        JSON.stringify(
          {
            rowId: getRowId(),
            cols: Array.from({ length: colsCount }, (_, i) => ({ colId: getColId(i === 0) })),
          },
          null,
          2
        )
      );
      break;
    }

    case 'action': {
      if (!args.length) {
        console.error('Error: Provide at least one API URL.');
        process.exit(1);
      }
      const actions = args.map((url) => ({ url }));
      const suffixes = actionSuffixes(actions);
      const out = actions.map((a, i) => ({
        url: a.url,
        suffix: suffixes[i],
        functionName: suffixes[i] === null ? null : getFunctionName(a.url) + suffixes[i],
        variableName: suffixes[i] === null ? null : getVariableName(a.url) + suffixes[i],
      }));
      console.log(JSON.stringify(out.length === 1 ? out[0] : out, null, 2));
      break;
    }

    case 'action-json': {
      const [filePath] = args;
      if (!filePath) {
        console.error('Error: Provide path to query.json or mutation.json.');
        process.exit(1);
      }
      const raw = JSON.parse(fs.readFileSync(path.resolve(filePath), 'utf8'));
      const actions = Array.isArray(raw) ? raw : [];
      const suffixes = actionSuffixes(actions);
      const out = actions.map((a, i) => ({
        url: a.url,
        method: a.method || 'GET',
        suffix: suffixes[i],
        functionName: suffixes[i] === null ? null : getFunctionName(a.url) + suffixes[i],
        variableName: suffixes[i] === null ? null : getVariableName(a.url) + suffixes[i],
      }));
      console.log(JSON.stringify(out, null, 2));
      break;
    }

    case 'paths': {
      const positional = args.filter((a) => !a.startsWith('--'));
      const [output, alias] = positional;
      if (!output || !alias) {
        console.error('Error: <output> and <alias> are required.');
        process.exit(1);
      }
      const isCorePage = args.includes('--core');
      const isEdit = args.includes('--edit');
      console.log(
        JSON.stringify(
          {
            output,
            alias,
            url: getPageUrl({ output, alias, isEdit }),
            importPath: getImportPath({ output, alias, isCorePage, isEdit }),
            componentPath: getComponentPath({ output, alias, isCorePage, isEdit }),
          },
          null,
          2
        )
      );
      break;
    }

    default:
      console.error(`Unknown command: ${cmd}`);
      printUsage();
      process.exit(1);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runCli(process.argv.slice(2));
}
