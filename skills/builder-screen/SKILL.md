---
name: builder-screen
description: >-
  Create or edit Maestro Screen Builder screens (frontend or customer-portal)
  and add/update fields cleanly without breaking Builder Load/Save. Uses the
  bundled scripts/builder-ids.mjs (exact Builder functions) and
  scripts/validate-screen.mjs.
---

# Maestro Builder — Create or Edit a Screen

Generate or modify Maestro Screen Builder screens (`frontend` or `customer-portal`) so they open and **Save** cleanly in the Builder.

## Hard Rules (Non-Negotiable)
1. **NEVER invent IDs, `.tsx` filenames, or `query`/`mutation` function names by hand.** ALWAYS run the bundled [builder-ids.mjs](./scripts/builder-ids.mjs) (exact functions from `~/Documents/GitHub/builder`):
   - New page: `node "<skillDir>/scripts/builder-ids.mjs" page`
   - New component(s): `node "<skillDir>/scripts/builder-ids.mjs" comp <ComponentType> [count]`
   - New modal: `node "<skillDir>/scripts/builder-ids.mjs" modal`
   - New row/cols: `node "<skillDir>/scripts/builder-ids.mjs" row [cols]`
   - Query/Mutation names: `node "<skillDir>/scripts/builder-ids.mjs" action "<url>"` (or `action-json <file>`)
   - Paths/imports: `node "<skillDir>/scripts/builder-ids.mjs" paths "<output>" "<alias>"`
2. **1 component per column (`col.components.length <= 1`)**: Builder only reads `col.components[0]`.
3. **Zero orphan components**: Every `componentId` in `components.json` MUST be reachable from `page.json -> layout.rows` → `comp.children.cols` (or `property.items[].rows` in `Tabs`/`Collapse`) or `page.json -> modals`.
4. **Exact file naming**: `_components/${componentType}_${componentId}.tsx` (Builder `removeFilesExclude` deletes any extra/mismatched `.tsx` on Save).
5. **Container `nested` property**:
   - `Form`, `Card`, `Grid`, `Modal`, `Space`, `FormList` → `"nested": "wrapper"` (or `"direct"`) + `children: { rowId, cols, numberOfColumn, property }`.
   - `Radio`, `Tabs`, `Collapse` → `"nested": "items"`.
   - Leaf widgets (`Input`, `Select`, `DatePicker`, `Checkbox`, `Button`, `Text`, `Address`, `PhoneNumber`, `SketchPad`, etc.) → no `children`.
6. **Protect custom TSX with `"isCustomCode": true`** in `components.json` whenever a component has custom hooks, `usePageContext`, conditional visibility, custom `onFinish`, or `Steps`. Note: adding children inside an `isCustomCode: true` `Form` requires manually rendering/mapping them in `Form_<id>.tsx` + `mutation.ts` + JSONs.
7. **Optional query params**: Always set `"validateParams": true` in `query.json` / `page.json -> queries` when an endpoint has optional params.
8. **Own `PageContext` import only**: Components MUST import `usePageContext` from their own screen (`<importPath>/PageContext` or `../PageContext`), never from another screen.
9. **ALWAYS run [validate-screen.mjs](./scripts/validate-screen.mjs) before finishing** and give the user the `localStorage` clear snippet if the screen already existed in the Builder.

---

## Workflow

### Step 1 — Gather Context & Inspect Backend First
Ask the user only for missing details (do not scan unrelated files):
- Target project (`frontend` vs `customer-portal`), screen path (`<output>/<alias>`), and whether it's new or existing.
- Backend Controller + Service paths (if applicable) to confirm exact `GET`/`POST` URLs, required/optional params, response shape (`data.*` / `formData.*`), field names, and JSDoc (`@type {endpoint}`, `@method`, `@param`, `@returns`).

### Step 2 — Generate Exact IDs & Action Names via Script
Run `scripts/builder-ids.mjs` to obtain every `pageId`, `componentId` (16 lowercase hex chars), `componentName`, `fileName`, `rowId`, `colId`, `importPath`, `fetch...` and `result...` name.

### Step 3 — Keep Both Layers 100% Synchronized
- **JSON Layer (Builder Source of Truth):**
  1. `page.json` (`pageId`, `title`, `alias`, `url`, `output`, `template`, `templateLayout`, `templateId`, `layout.rows`, `modals`, `pageState`, `queries`, `mutations`)
  2. `components.json` (flat array of all components, zero orphans)
  3. `query.json` (identical to `page.json -> queries`)
  4. `mutation.json` (identical to `page.json -> mutations` and `Form.mutation`)
- **Compiled TS/TSX Layer:**
  1. `page.tsx` (forward all required `searchParams` like `claimID`, `fnolID`, `policyID`, `claimCode`, `reportID` to queries and pass `resolver` into `<PageContextProvider>`)
  2. `PageContext.tsx` (declare every state in `page.json -> pageState`)
  3. `query.ts` & `mutation.ts` (destructure and send **every** param defined in JSON; missing destructured params are dropped silently)
  4. `_components/<ComponentType>_<componentId>.tsx` (`Select` reads `pageContext?.resolver?.<resultVarName>?.data?.<arrayField>`; leave `optionLabel`/`optionValue` empty for `{ id, value, label }`; in custom `Form_<id>.tsx`, hydrate with `form.setFieldsValue(data)` + sync `pageContext` flags + map all fields in `onFinish`).

### Step 4 — Mandatory Validation & `localStorage` Reminder
Run:
```bash
node "<skillDir>/scripts/validate-screen.mjs" "<ABSOLUTE_SCREEN_DIR>"
```
Fix every reported error until `ok: true` (`errors: []`). If the screen was previously opened in the Builder browser, always include the `localStorageClear` command from the validator output so the user clears Builder cache (`F12` → Console + reload) before pressing **Save**.
