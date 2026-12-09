---
name: builder
description: >-
  Quick reference and entry point for Maestro Screen Builder commands
  (/builder-screen, /builder-migrate, /builder-validate). Also routes
  subcommands like "/builder screen", "/builder migrate", or "/builder validate".
---

# Maestro Builder — Quick Reference & Command Router

If the user passed a subcommand after `/builder` (with or without `:`):
- `screen` / `:screen` → follow the **`builder-screen`** skill.
- `migrate` / `:migrate` → follow the **`builder-migrate`** skill.
- `validate` / `:validate` → follow the **`builder-validate`** skill.

If the user invoked `/builder` alone (or `help` / `:help`), reply in **Spanish** with this compact one-shot card and change nothing (do not scan files):

- **`/builder-screen`**: Crear o editar una pantalla nativa (`frontend` o `customer-portal`) usando `scripts/builder-ids.mjs` (IDs, nombres `.tsx` y funciones `BaseAction` exactas del Builder) y validando al final.
- **`/builder-migrate`**: Copiar o migrar una pantalla entre cualquier par de proyectos del Builder (ej. `frontend` ↔ `customer-portal`), pidiendo rutas origen/destino y validando al final.
- **`/builder-validate`**: Ejecuta `scripts/validate-screen.mjs` sobre una pantalla (1 comp/col, cero huérfanos, coincidencia exacta de `.tsx` y archivos sobrantes, schema real de `~/Documents/GitHub/builder`, imports de `PageContext`, sincronía de JSON y comando para limpiar `localStorage`).
