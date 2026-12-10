<#
.SYNOPSIS
  Installs the Maestro Builder plugin/skills (with embedded deterministic Node.js
  ID generator and screen validator scripts) into Antigravity, VS Code Copilot
  Chat (~/.copilot/skills), Claude Code, Cursor, Codex, or universal ~/.agents/skills.

.EXAMPLE
  .\install.ps1 -Target all
  .\install.ps1 -Target vscode-global
  .\install.ps1 -Target codex
  .\install.ps1 -Target antigravity
  .\install.ps1 -Target vscode-project -ProjectPath "C:\dev\my-repo"
#>
param(
  [ValidateSet("antigravity", "vscode-global", "vscode-project", "claude", "cursor", "codex", "universal", "all")]
  [string]$Target = "all",
  [string]$ProjectPath = (Get-Location).Path
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$Skills = @("builder", "builder-screen", "builder-migrate", "builder-validate")
$ScriptSkills = @("builder-screen", "builder-migrate", "builder-validate")

function Ensure-Dir([string]$Path) {
  if (-not (Test-Path $Path)) {
    New-Item -ItemType Directory -Path $Path -Force | Out-Null
  }
}

function Sync-SkillScripts {
  $srcScripts = Join-Path $RepoRoot "scripts"
  foreach ($skill in $ScriptSkills) {
    $dstScripts = Join-Path $RepoRoot "skills\$skill\scripts"
    Ensure-Dir $dstScripts
    Copy-Item (Join-Path $srcScripts "builder-ids.mjs") (Join-Path $dstScripts "builder-ids.mjs") -Force
    Copy-Item (Join-Path $srcScripts "validate-screen.mjs") (Join-Path $dstScripts "validate-screen.mjs") -Force
  }
}

function Copy-Skills([string]$DestSkillsDir, [switch]$ManualOnly) {
  Ensure-Dir $DestSkillsDir
  foreach ($skill in $Skills) {
    $src = Join-Path $RepoRoot "skills\$skill"
    $dst = Join-Path $DestSkillsDir $skill
    if (Test-Path $dst) { Remove-Item -Path $dst -Recurse -Force }
    Copy-Item -Path $src -Destination $dst -Recurse -Force

    if ($ManualOnly) {
      # For Copilot local models: disable automatic model loading so skills only run on explicit /builder* slash invocation
      $skillFile = Join-Path $dst "SKILL.md"
      $content = Get-Content -Path $skillFile -Raw
      if ($content -notmatch "disable-model-invocation:") {
        $content = $content -replace "(?m)^name:\s*(.+)$", "name: `$1`ndisable-model-invocation: true"
        Set-Content -Path $skillFile -Value $content -Encoding UTF8 -NoNewline
      }
    }
  }
}

function Install-Antigravity {
  $dest = Join-Path $HOME ".gemini\config\plugins\maestro-builder"
  Ensure-Dir $dest
  Ensure-Dir (Join-Path $dest "assets")

  Copy-Item (Join-Path $RepoRoot "plugin.json") (Join-Path $dest "plugin.json") -Force
  Copy-Item (Join-Path $RepoRoot "README.md") (Join-Path $dest "README.md") -Force
  Copy-Item (Join-Path $RepoRoot "assets\logo.svg") (Join-Path $dest "assets\logo.svg") -Force
  Copy-Skills (Join-Path $dest "skills")

  Write-Host "[OK] Antigravity plugin installed -> $dest" -ForegroundColor Green
}

function Install-VSCodeGlobal {
  $copilotSkills = Join-Path $HOME ".copilot\skills"
  Copy-Skills $copilotSkills -ManualOnly
  Write-Host "[OK] VS Code Copilot skills installed -> $copilotSkills" -ForegroundColor Green
}

function Install-VSCodeProject([string]$Root) {
  Copy-Skills (Join-Path $Root ".github\skills") -ManualOnly
  Copy-Skills (Join-Path $Root ".agents\skills")
  Write-Host "[OK] VS Code / Copilot project skills installed -> $Root" -ForegroundColor Green
}

function Install-Claude {
  $dest = Join-Path $HOME ".claude\skills"
  Copy-Skills $dest
  Write-Host "[OK] Claude Code skills installed -> $dest" -ForegroundColor Green
}

function Install-Cursor([string]$Root) {
  Copy-Skills (Join-Path $Root ".cursor\skills")
  Write-Host "[OK] Cursor skills installed -> $Root\.cursor\skills" -ForegroundColor Green
}

function Install-Universal {
  $dest = Join-Path $HOME ".agents\skills"
  Copy-Skills $dest
  Write-Host "[OK] Universal Agent Skills installed -> $dest" -ForegroundColor Green
}

Sync-SkillScripts

switch ($Target) {
  "antigravity"    { Install-Antigravity }
  "vscode-global"  { Install-VSCodeGlobal }
  "vscode-project" { Install-VSCodeProject $ProjectPath }
  "claude"         { Install-Claude }
  "cursor"         { Install-Cursor $ProjectPath }
  "codex"          { Install-Universal }
  "universal"      { Install-Universal }
  "all" {
    Install-Antigravity
    Install-VSCodeGlobal
    Install-Universal
    Install-Claude
  }
}
