---
name: builder-migrate
description: >-
  Migrate a Maestro Screen Builder screen between frontend (Backoffice Cards)
  and customer-portal (Steps), keeping backend auth, Steps/Grid tree integrity,
  exact IDs/filenames (via scripts/builder-ids.mjs), imports, and JSONs in sync.
---

# Maestro Builder — Migrate Screen (`frontend` ↔ `customer-portal`)

Migrate screens cleanly between `frontend` (Cards) and `customer-portal` (Steps) without orphans, broken imports, or Builder Save errors.

## Hard Rules
- **NEVER invent IDs, `.tsx` filenames, or `fetch`/`result` names by hand.** Run [builder-ids.mjs](./scripts/builder-ids.mjs) for every new `pageId`, `componentId`, `rowId`, `colId`, `importPath`, and portal action name.
- **ALWAYS run [validate-screen.mjs](./scripts/validate-screen.mjs)** on the destination directory before finishing.

---

## Project Differences (`frontend` vs `customer-portal`)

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

---

## Migration Steps (`frontend` → `customer-portal`)

1. **Portal Backend Endpoints:**
   - Add `actions.get<Form>Data` in `Website/api/controllers/endpoints/portal/dwc/index.js`: authorize policy and delegate to `co_dwcService.<form>.getFormData({ context: 'claims', policyID, claimCode, policy, isPortal: true, portalUserID }, reportID)`.
   - Add `actions.save<Form>Data` in `Website/api/controllers/endpoints/portal/dwc/save.js`: authorize policy, resolve claim (`Co_ClaimData`), validate params, delegate to `co_dwcService.<form>.saveFormData(...)` + `co_dwcService.logDwcHistory(...)`.
2. **Generate New IDs & Portal Action Names via Script:**
   - Run `node "<skillDir>/scripts/builder-ids.mjs" page` for the new `pageId`.
   - Run `node "<skillDir>/scripts/builder-ids.mjs" comp Form`, `comp Grid`, `comp Steps` for new portal wrapper components.
   - Run `node "<skillDir>/scripts/builder-ids.mjs" action "/api/v1/portal/dwc/index?action=get<Form>Data" "/api/v1/portal/dwc/save?action=save<Form>Data"` for exact `fetchPortalDwc...` / `resultPortalDwc...` names.
3. **Copy & Adapt `_components/*.tsx`:**
   - Copy source `_components/*.tsx` to destination.
   - Rewrite every `@app/(dashboard)//dwc/<num>` import to `@app/(dashboard)//policy/dwc/<num>` (especially `PageContext`).
   - Remove outer backoffice `Card` and `Cancel`/`Save`/`Save and Exit` buttons (and their entries from `components.json` so no orphan/stray `.tsx` remains).
   - Update `Select` components reading `pageContext.resolver` to use `resultPortalDwcIndexActionGet<Form>Data`.
   - Ensure `SketchPad` uses interactive `<CustomSketchPad property={_property} />` (not `ReadOnlySignature`).
4. **Build the `Steps` Structure (Zero-Orphan Tree Rule):**
   - `Form_<id>.tsx` (`isCustomCode: true`): read `policyID`, `claimCode`, `reportID`; load from `resolver` (fallback to `fetchPortalDwcIndexAction...`); sync `pageContext`; save via `fetchPortalDwcSaveAction...`; redirect to `/policy/dwc?policyID=...`.
   - `Grid_<id>.tsx` (`isCustomCode: true`): renders `<Steps_<id> />`.
   - **CRITICAL in `components.json`**: The parent `Grid` MUST list in `children.cols` BOTH the `Steps` component AND every step's `Card`/`Grid` (strictly **1 component per `col`**), even though `Grid_<id>.tsx` only renders `<Steps_<id> />`. This prevents Builder from purging steps on Save.
   - `Steps_<id>.tsx` (`isCustomCode: true`): defines `steps` (`title`, `content: <Card_... />`, `fields: [...]`), manages `current`, per-step `form.validateFields(steps[i].fields)`, `sessionStorage` snapshot, and `Cancel`/`Previous`/`Next`/`Finish` buttons.
5. **Sync All 4 JSONs & Compiled Files:**
   - `page.json`, `components.json`, `query.json`, `mutation.json` + `page.tsx`, `PageContext.tsx`, `query.ts`, `mutation.ts` (all pointing to `/api/v1/portal/dwc/...`, with `"validateParams": true` on optional query params).
6. **Mandatory Validation:**
   ```bash
   node "<skillDir>/scripts/validate-screen.mjs" "<DESTINATION_SCREEN_DIR>"
   ```
   Fix all errors until `ok: true` and share the `localStorageClear` command with the user.
