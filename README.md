# Maestro Builder Plugin

Plugin multi-agente para generar, editar, migrar y validar pantallas de **Maestro Screen Builder** (`frontend` y `customer-portal`) usando las **mismas funciones deterministas** del Builder para IDs, nombres de archivos `.tsx`, funciones de `query`/`mutation` y validación estructural.

> **Sin reglas globales intrusivas:** sus skills se invocan bajo demanda (y en VS Code Copilot incluyen `disable-model-invocation: true`) para no consumir contexto en proyectos que no usan el Builder ni saturar modelos locales.

---

## Comandos (prefijo único `/builder`)

| Comando | Para qué sirve |
| :--- | :--- |
| `/builder` | Referencia rápida y enrutador (`/builder screen`, `/builder migrate`, `/builder validate`). |
| `/builder-screen` | Crear o editar una pantalla nativa (`frontend` o `customer-portal`) o agregar campos, usando `scripts/builder-ids.mjs` y validando al final. |
| `/builder-migrate` | Copiar o migrar una pantalla entre cualquier par de proyectos del Builder (ej. `frontend` ↔ `customer-portal`), pidiendo rutas origen/destino y validando al final. |
| `/builder-validate` | Ejecutar `scripts/validate-screen.mjs` sobre cualquier pantalla y obtener el diagnóstico + comando exacto para limpiar `localStorage` del Builder. |

---

## Scripts deterministas incluidos (Node.js puro, sin dependencias)

Replican exactamente el código real de `~/Documents/GitHub/builder`:
- **`scripts/builder-ids.mjs`** (`current.ts`, `BaseComponent.ts`, `PageDraft.ts`, `BaseAction.ts`, `helper.ts`):
  ```bash
  node scripts/builder-ids.mjs page
  node scripts/builder-ids.mjs comp Form 1
  node scripts/builder-ids.mjs comp Input 3
  node scripts/builder-ids.mjs modal
  node scripts/builder-ids.mjs row 2
  node scripts/builder-ids.mjs action "/api/v1/portal/dwc/index?action=getDWC006Data"
  node scripts/builder-ids.mjs action-json "<ruta>/query.json"
  node scripts/builder-ids.mjs paths "(dashboard)//policy/dwc" "006"
  ```
- **`scripts/validate-screen.mjs`**:
  ```bash
  node scripts/validate-screen.mjs "<ruta-absoluta-de-la-pantalla>"
  ```
  Valida `col.components.length <= 1`, cero huérfanos, IDs duplicados/inválidos, coincidencia exacta `_components/<ComponentType>_<componentId>.tsx`, archivos `.tsx` sobrantes que `removeFilesExclude` borraría, `componentType` contra los schemas reales en `~/Documents/GitHub/builder/src/maestro/widgets/*/schema.ts` (si existe), imports de `PageContext`, sincronía de los 4 JSON, `validateParams` y devuelve el snippet exacto de `localStorage.removeItem(...)`.

---

## Instalación en Windows (PowerShell)

```powershell
# Solo VS Code Copilot Chat (~\.copilot\skills, optimizado para modelos locales)
.\install.ps1 -Target vscode-global

# Solo Antigravity (~/.gemini/config/plugins/maestro-builder)
.\install.ps1 -Target antigravity

# Todos los agentes locales (Antigravity + VS Code Copilot + ~/.agents/skills + Claude Code)
.\install.ps1 -Target all

# Por proyecto (VS Code / Copilot / .agents/skills o Cursor)
.\install.ps1 -Target vscode-project -ProjectPath "C:\ruta\a\tu\repo"
.\install.ps1 -Target cursor -ProjectPath "C:\ruta\a\tu\repo"
```

---

## Instalación en Linux / macOS (Bash)

Clona el repositorio en tu laptop Linux y ejecuta `bash install.sh` (o dale permisos con `chmod +x install.sh`):

```bash
chmod +x install.sh

# Solo VS Code Copilot Chat (~/.copilot/skills, optimizado para modelos locales)
./install.sh vscode-global

# Solo Antigravity (~/.gemini/config/plugins/maestro-builder)
./install.sh antigravity

# Todos los agentes locales (Antigravity + VS Code Copilot + ~/.agents/skills + Claude Code)
./install.sh all

# Por proyecto (VS Code / Copilot / .agents/skills o Cursor)
./install.sh vscode-project /ruta/a/tu/repo
./install.sh cursor /ruta/a/tu/repo
```

*(También puedes correrlo sin `chmod` usando `bash install.sh all`.)*

---

## Instalación desde GitHub (`npx skills`)

Una vez subido este repositorio a GitHub:
```bash
npx skills add <tu-usuario>/maestro-builder
```
