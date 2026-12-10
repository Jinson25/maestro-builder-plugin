#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:-all}"
PROJECT_PATH="${2:-$(pwd)}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILLS=(builder builder-screen builder-migrate builder-validate)
SCRIPT_SKILLS=(builder-screen builder-migrate builder-validate)

inject_manual_only() {
  local file="$1"
  if grep -q "disable-model-invocation:" "$file"; then
    return
  fi
  local tmp
  tmp="$(mktemp)"
  awk '
    BEGIN { inserted = 0 }
    {
      sub(/\r$/, "")
      print
      if (!inserted && $0 ~ /^name:[[:space:]]*/) {
        print "disable-model-invocation: true"
        inserted = 1
      }
    }
  ' "$file" > "$tmp"
  mv "$tmp" "$file"
}

sync_skill_scripts() {
  for skill in "${SCRIPT_SKILLS[@]}"; do
    mkdir -p "$REPO_ROOT/skills/$skill/scripts"
    cp "$REPO_ROOT/scripts/builder-ids.mjs" "$REPO_ROOT/skills/$skill/scripts/builder-ids.mjs"
    cp "$REPO_ROOT/scripts/validate-screen.mjs" "$REPO_ROOT/skills/$skill/scripts/validate-screen.mjs"
    chmod +x "$REPO_ROOT/skills/$skill/scripts/builder-ids.mjs" "$REPO_ROOT/skills/$skill/scripts/validate-screen.mjs"
  done
}

copy_skills() {
  local dest="$1"
  local manual_only="${2:-false}"
  mkdir -p "$dest"

  for skill in "${SKILLS[@]}"; do
    rm -rf "$dest/$skill"
    cp -R "$REPO_ROOT/skills/$skill" "$dest/$skill"
    if [[ "$manual_only" == "true" ]]; then
      inject_manual_only "$dest/$skill/SKILL.md"
    fi
  done
}

install_antigravity() {
  local dest="$HOME/.gemini/config/plugins/maestro-builder"
  mkdir -p "$dest/assets"
  cp "$REPO_ROOT/plugin.json" "$dest/plugin.json"
  cp "$REPO_ROOT/README.md" "$dest/README.md"
  cp "$REPO_ROOT/assets/logo.svg" "$dest/assets/logo.svg"
  copy_skills "$dest/skills" "false"
  echo "[OK] Antigravity plugin installed -> $dest"
}

install_vscode_global() {
  copy_skills "$HOME/.copilot/skills" "true"
  echo "[OK] VS Code Copilot skills installed -> $HOME/.copilot/skills"
}

install_vscode_project() {
  local root="$1"
  copy_skills "$root/.github/skills" "true"
  copy_skills "$root/.agents/skills" "false"
  echo "[OK] VS Code / Copilot project skills installed -> $root"
}

install_claude() {
  copy_skills "$HOME/.claude/skills" "false"
  echo "[OK] Claude Code skills installed -> $HOME/.claude/skills"
}

install_cursor() {
  local root="$1"
  copy_skills "$root/.cursor/skills" "false"
  echo "[OK] Cursor skills installed -> $root/.cursor/skills"
}

install_universal() {
  copy_skills "$HOME/.agents/skills" "false"
  echo "[OK] Universal Agent Skills installed -> $HOME/.agents/skills"
}

sync_skill_scripts

case "$TARGET" in
  antigravity)    install_antigravity ;;
  vscode-global)  install_vscode_global ;;
  vscode-project) install_vscode_project "$PROJECT_PATH" ;;
  claude)         install_claude ;;
  cursor)         install_cursor "$PROJECT_PATH" ;;
  codex)          install_universal ;;
  universal)      install_universal ;;
  all)
    install_antigravity
    install_vscode_global
    install_universal
    install_claude
    ;;
  *)
    echo "Usage: $0 [antigravity|vscode-global|vscode-project|claude|cursor|codex|universal|all] [project_path]"
    exit 1
    ;;
esac
