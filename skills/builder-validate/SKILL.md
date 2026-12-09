---
name: builder-validate
description: >-
  Run the deterministic Maestro Screen Builder validator (scripts/validate-screen.mjs)
  on a screen folder to verify 1 component per column, zero orphans, exact
  Builder componentId/.tsx filenames, widget schema types, PageContext imports,
  JSON sync, and output the localStorage clear command.
---

# Maestro Builder — Screen Validator

Run the bundled deterministic validator on any Maestro screen folder (`frontend` or `customer-portal`).

## Hard Rules
- Do NOT scan unrelated folders; ask only for `<screenDir>` if the user did not provide it.
- Do NOT modify any files until the user approves the proposed fixes.

## Steps

1. If the screen path is missing, ask the user for the exact screen directory (e.g. `customer-portal/app/(dashboard)/policy/dwc/006`).
2. Run the bundled validator:
   ```bash
   node "<skillDir>/scripts/validate-screen.mjs" "<ABSOLUTE_SCREEN_DIR>"
   ```
   *(By default it also validates `componentType` against `~/Documents/GitHub/builder/src/maestro/widgets/*/schema.ts` when present. Pass `--builder "<path>"` to override.)*
3. Present a concise report in **Spanish**:
   - **Estado:** `✅ VÁLIDA` (`ok: true`) o `❌ CON ERRORES` (`ok: false`) + conteo de componentes y si `builderSchemaChecked` estuvo activo.
   - **Errores críticos** (bloquean Load/Save del Builder) y **Advertencias**.
   - **Comando obligatorio para limpiar `localStorage` en el Builder (`F12` → Console + recargar):** mostrar exactamente `localStorageClear` del JSON de salida.
   - Si se requieren nuevos IDs o nombres exactos para corregir errores, usar [builder-ids.mjs](./scripts/builder-ids.mjs) (nunca inventarlos a mano).
