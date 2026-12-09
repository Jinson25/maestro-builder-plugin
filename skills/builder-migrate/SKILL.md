---
name: builder-migrate
description: >-
  Copy or migrate a Maestro Screen Builder screen between any two projects
  (e.g. frontend <-> customer-portal, core <-> company), asking only for
  source/destination paths, updating IDs, imports, layout, endpoints, and
  validating with scripts/validate-screen.mjs.
---

# Maestro Builder — Migrate / Copy Screen Between Projects

Copy or migrate any Maestro Screen Builder screen from one project/route to another without orphans, broken `PageContext` imports, or Builder Save errors.

## Hard Rules
- **DO NOT scan unrelated folders.** Ask the user for the exact source and destination paths first.
- **NEVER invent IDs, `.tsx` filenames, `importPath`, or `fetch`/`result` names by hand.** Run [builder-ids.mjs](./scripts/builder-ids.mjs) for every new `pageId`, `componentId`, `rowId`, `colId`, `importPath`, and action name.
- **ALWAYS run [validate-screen.mjs](./scripts/validate-screen.mjs)** on the destination folder before finishing.

---

## Step 1 — Ask for Migration Context (Only What Is Missing)

Ask in one short message:
1. **Ruta origen** (`<srcScreenDir>`) y **ruta destino** (`<dstScreenDir>`).
2. **Metadatos destino** (si cambian): `output`, `alias`, `template` / `templateId`, `isCorePage`.
3. **Layout**: ¿Se conserva igual o cambia de estructura (ej. `Cards → Steps` o `Steps → Cards`)?
4. **Endpoints / parámetros**: ¿Mantiene las mismas URLs o apunta a endpoints distintos (indica ruta del controller si hay que adaptarlo)?

---

## Step 2 — Generic Project-to-Project Migration Protocol

1. **Compute Exact Destination Paths & New IDs via Script:**
   - `node "<skillDir>/scripts/builder-ids.mjs" paths "<dstOutput>" "<dstAlias>"` *(add `--core` / `--edit` if applicable)* → exact `url`, `importPath`, `componentPath`.
   - `node "<skillDir>/scripts/builder-ids.mjs" page` → brand-new `pageId` (UUID v4) so destination never collides with source in Builder `localStorage`.
   - `node "<skillDir>/scripts/builder-ids.mjs" comp <Type> [count]` → exact `componentId`, `componentName`, `.tsx` filename for any newly added wrapper/component.
   - `node "<skillDir>/scripts/builder-ids.mjs" action "<url1>" "<url2>"` → exact `fetch...` / `result...` names if endpoint URLs change.
2. **Copy & Rewrite `_components/*.tsx`:**
   - Copy the needed `_components/*.tsx` from source to destination.
   - Rewrite **every** import referencing the source `importPath` (especially `usePageContext` from `.../PageContext`) to the exact destination `importPath` (or `../PageContext`).
   - Update `pageContext.resolver.<resultVarName>` references if query URLs changed.
   - Remove any `.tsx` files no longer referenced in `components.json` (Builder `removeFilesExclude` deletes stray `.tsx` files on Save).
   - Keep `"isCustomCode": true` on any `.tsx` with custom hooks, handlers, or layout code.
3. **Adapt Layout (If Structure Changes):**
   - **Cards → Steps**: Wrap step cards inside `Form` → `Grid` (`isCustomCode: true`) → `Steps` (`isCustomCode: true`). **CRITICAL:** In `components.json`, the parent `Grid` MUST list in `children.cols` BOTH the `Steps` component AND every step's `Card`/`Grid` (**1 component per `col`**), even if `Grid_<id>.tsx` only renders `<Steps_<id> />`.
   - **Steps → Cards**: Remove the `Steps`/`Grid` wrapper from `components.json` and `_components/`, place step `Card`s directly inside `Form.children.cols` (**1 component per `col`**), and add destination action buttons (e.g. `Cancel`/`Save`).
4. **Sync All 4 JSONs & Compiled Files:**
   - Update `page.json` (new `pageId`, destination `output`, `alias`, `url`, `template`, `templateId`, `queries`, `mutations`).
   - Sync `query.json` ↔ `page.json.queries` (keep `"validateParams": true` on queries with optional params) and `mutation.json` ↔ `page.json.mutations` ↔ `Form.mutation`.
   - Update `page.tsx` (`searchParams`, query calls, `resolver`), `PageContext.tsx`, `query.ts`, and `mutation.ts` (destructure and forward **all** params).
   - Adapt backend controller/auth if destination uses different endpoints.
5. **Mandatory Validation:**
   ```bash
   node "<skillDir>/scripts/validate-screen.mjs" "<dstScreenDir>"
   ```
   Fix all errors until `ok: true` and share the `localStorageClear` command with the user.

---

## Reference Example: `frontend` (Backoffice Cards) ↔ `customer-portal` (Steps)

Use this table as a concrete reference when migrating between `frontend` and `customer-portal` (e.g. DWC forms):

| Aspect | `frontend` (Backoffice) | `customer-portal` (Customer Portal) |
| :--- | :--- | :--- |
| **Base path** | `frontend/src/app/(dashboard)/dwc/<num>` | `customer-portal/app/(dashboard)/policy/dwc/<num>` |
| **`output` in `page.json`** | `"(dashboard)//dwc"` | `"(dashboard)//policy/dwc"` |
| **`template` in `page.json`** | `template: null` | `template: "(dashboard)//policy"`, `templateId: "ab1ab577-03e5-44e6-a7cc-455e1c46030d"` |
| **Visual layout** | Stacked `Card`s inside `Form` + `Cancel`, `Save`, `Save and Exit` | `Form` → `Grid` (`isCustomCode: true`) → `Steps` (`isCustomCode: true`) with 1 `Card`/`Grid` per step + `Cancel`/`Previous` & `Next`/`Finish` |
| **URL params** | `claimID` or `fnolID` + optional `reportID` | `policyID` + `claimCode` + optional `reportID` |
| **Backend controllers** | `Website/api/controllers/claim/dwc/{index,save}.js` (`/api/v1/claim/dwc/...`) | `Website/api/controllers/endpoints/portal/dwc/{index,save}.js` (`/api/v1/portal/dwc/...`) |
| **Backend auth** | Internal session (`Co_ClaimData` / `Co_FnolData`) | `portalPolicyAuthService.authorizePortalPolicy(req, policyID, { featureRights: ['allowClaimsAccess'] })` + `isPortal: true` |
| **Signature (`SketchPad`)** | Read-only (`ReadOnlySignature`) | Interactive (`CustomSketchPad`) |
