# Install or update the same local Video Creator skill in Codex and/or Claude Code.
# Run from a trusted checkout of visual-news-studio. No model or tool downloads.
[CmdletBinding()]
param(
    [ValidateSet('Both','Codex','Claude')]
    [string]$Agent = 'Both',
    [ValidateSet('User','Project')]
    [string]$Scope = 'User',
    [string]$ProjectPath = (Get-Location).Path,
    [switch]$Check
)
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'skills\video-creator'
$required = @(
    'SKILL.md',
    'scripts\doctor.py',
    'scripts\publish.py',
    'scripts\discovery.py',
    'references\discovery.md',
    'references\audience-publishing.md',
    'scripts\render.mjs',
    'scripts\preview-motion-audit.py',
    'scripts\preview-storyboard.py',
    'scripts\audio\action_foley.py',
    'scripts\audio\vocal_activity.py',
    'scripts\audio\production_vocal_activity.py',
    'scripts\styles\shared\motion.js',
    'scripts\lib\scene-world.mjs',
    'scripts\lib\scene-actions.mjs',
    'scripts\lib\spatial-projection.mjs',
    'scripts\lib\scene-craft.mjs',
    'references\scene-craft.md',
    'references\executable-scene.md',
    'references\spatial-projection.md',
    'references\speech-choreography.md',
    'references\parametric-construction.md',
    'scripts\styles\paper-explainer\construction.js',
    'scripts\pose-sheet.mjs',
    'scripts\lib\pose-sheet-contract.mjs',
    'scripts\styles\shared\scene-runtime.mjs',
    'scripts\styles\shared\scene-context.mjs',
    'scripts\styles\paper-explainer\scene-adapter.mjs',
    'scripts\lib\narration-data.mjs',
    'references\pose-sheet.md',
    'scripts\lib\preview-review.mjs',
    'scripts\lib\production-contract.mjs',
    'scripts\lib\beat-contract.mjs',
    'scripts\lib\claim-contract.mjs',
    'scripts\lib\assemble-sources.mjs',
    'scripts\assemble-topic.mjs',
    'references\subject-neutral-production.md',
    'scripts\preflight.mjs',
    'scripts\lib\action-checks.mjs',
    'references\action-verification.md',
    'references\visual-news.md',
    'scripts\styles\shared\presentation.js',
    'scripts\preferences.py',
    'scripts\project.py',
    'scripts\plan.py',
    'scripts\qa.py',
    'scripts\narration\stage.py',
    'references\scene-first.md',
    'references\original-svg-craftsmanship.md',
    'references\svg-construction-method.md',
    'references\reference-index.md',
    'references\styles\paper-explainer.md',
    'references\styles\whiteboard.md',
    'references\styles\flat-science.md',
    'references\styles\tech-explainer.md',
    'references\styles\data-storytelling.md',
    'references\styles\kinetic-typography.md',
    'references\styles\x-ray-explainer.md',
    'references\styles\documentary.md',
    'references\styles\3d-explainer.md',
    'references\styles\adaptive-hybrid.md',
    'references\locales\hi-IN.md',
    'references\locales\kn-IN.md',
    'references\locales\te-IN.md',
    'references\locales\ta-IN.md',
    'references\locales\en-IN.md',
    'scripts\styles\paper-explainer\backend.mjs',
    'scripts\styles\whiteboard\backend.mjs',
    'scripts\styles\flat-science\backend.mjs',
    'scripts\styles\tech-explainer\backend.mjs',
    'scripts\styles\data-storytelling\backend.mjs',
    'scripts\styles\kinetic-typography\backend.mjs',
    'scripts\styles\x-ray-explainer\backend.mjs',
    'scripts\styles\documentary\backend.mjs',
    'scripts\styles\3d-explainer\backend.mjs',
    'scripts\styles\adaptive-hybrid\backend.mjs'
)
foreach ($file in $required) {
    if (-not (Test-Path -LiteralPath (Join-Path $source $file) -PathType Leaf)) {
        throw "Incomplete checkout: missing $file"
    }
}
$versionLine = Select-String -LiteralPath (Join-Path $source 'SKILL.md') -Pattern '^\s+version:\s*(.+)$' | Select-Object -First 1
if (-not $versionLine) { throw 'Missing skill version' }
$version = $versionLine.Matches[0].Groups[1].Value.Trim()
$base = if ($Scope -eq 'User') { $HOME } else { (Resolve-Path -LiteralPath $ProjectPath).Path }
if (-not (Test-Path -LiteralPath $base -PathType Container)) { throw 'Invalid installation base' }
$agents = if ($Agent -eq 'Both') { @('Codex','Claude') } else { @($Agent) }
$backupRoot = Join-Path $HOME '.video-creator-install-backups'
$stamp = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
$sourceFiles = @(Get-ChildItem -LiteralPath $source -File -Recurse -Force)
$sourceHashes = @{}
foreach ($file in $sourceFiles) {
    if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Unexpected linked source: $($file.FullName)" }
    $rel = $file.FullName.Substring($source.Length).TrimStart('\','/')
    $sourceHashes[$rel] = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
}
$installed = @()
foreach ($name in $agents) {
    $hostDir = if ($name -eq 'Codex') { '.agents\skills' } else { '.claude\skills' }
    $parent = Join-Path $base $hostDir
    $target = Join-Path $parent 'video-creator'
    New-Item -ItemType Directory -Path $parent -Force | Out-Null
    if (Test-Path -LiteralPath $target) {
        $existing = Get-Item -LiteralPath $target -Force
        if (-not $existing.PSIsContainer -or ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Refusing to replace non-directory or linked installation: $target"
        }
    }
    $staged = Join-Path $parent ('.vc-stage-' + $stamp)
    $backup = Join-Path $backupRoot ($stamp + '-' + $name + '-' + $Scope)
    $movedOld = $false
    try {
        Copy-Item -LiteralPath $source -Destination $staged -Recurse -Force
        $stagedFiles = @(Get-ChildItem -LiteralPath $staged -File -Recurse -Force)
        if ($stagedFiles.Count -ne $sourceFiles.Count) { throw 'Staged package file count mismatch' }
        foreach ($rel in $sourceHashes.Keys) {
            $p = Join-Path $staged $rel
            if (-not (Test-Path -LiteralPath $p -PathType Leaf)) { throw "Missing copied file: $rel" }
            if ((Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $sourceHashes[$rel]) {
                throw "Copied file hash mismatch: $rel"
            }
        }
        if (Test-Path -LiteralPath $target) {
            New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
            Move-Item -LiteralPath $target -Destination $backup
            $movedOld = $true
        }
        Move-Item -LiteralPath $staged -Destination $target
    } catch {
        if ($movedOld -and -not (Test-Path -LiteralPath $target)) {
            Move-Item -LiteralPath $backup -Destination $target
        }
        throw
    } finally {
        if (Test-Path -LiteralPath $staged) { Remove-Item -LiteralPath $staged -Recurse -Force }
    }
    Write-Host "$name installed: $target ($version)"
    if ($movedOld) { Write-Host "Previous skill backed up: $backup" }
    $installed += $target
}
Write-Host 'Start a new agent session. Existing runtimes, preferences and projects were not modified.'
if ($Check) {
    if (-not (Get-Command python -ErrorAction SilentlyContinue)) { throw 'Skill installed, but Python was not found for the runtime check.' }
    foreach ($target in $installed) {
        Write-Host "Runtime check: $target"
        & python -I (Join-Path $target 'scripts\doctor.py')
        if ($LASTEXITCODE -ne 0) { Write-Warning 'Skill installed; doctor reports a runtime blocker. Follow its reported remedy.' }
    }
}
