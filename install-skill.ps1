# Install, update or safely uninstall the local Video Creator skill.
# Run from a trusted checkout of visual-news-studio. No model or tool downloads.
[CmdletBinding()]
param(
    [ValidateSet('Both','Codex','Claude','Antigravity')]
    [string]$Agent = 'Both',
    [ValidateSet('User','Project')]
    [string]$Scope = 'User',
    [string]$ProjectPath = (Get-Location).Path,
    [switch]$Check,
    [switch]$IncludeDeveloperTests,
    [string]$SkillsDirectory,
    [switch]$Uninstall
)
$ErrorActionPreference = 'Stop'
if ($Agent -eq 'Antigravity') {
    if (-not $SkillsDirectory) { throw 'Antigravity requires -SkillsDirectory pointing to its configured skills directory.' }
    if ($PSBoundParameters.ContainsKey('Scope') -or $PSBoundParameters.ContainsKey('ProjectPath')) { throw 'Use only -SkillsDirectory for Antigravity.' }
} elseif ($SkillsDirectory) { throw '-SkillsDirectory is supported only with -Agent Antigravity.' }
if ($Uninstall -and ($Check -or $IncludeDeveloperTests)) { throw '-Uninstall cannot be combined with -Check or -IncludeDeveloperTests.' }
$base = if ($Scope -eq 'User') { $HOME } else { (Resolve-Path -LiteralPath $ProjectPath).Path }
if (-not (Test-Path -LiteralPath $base -PathType Container)) { throw 'Invalid installation base' }
$agents = if ($Agent -eq 'Both') { @('Codex','Claude') } else { @($Agent) }
$backupRoot = Join-Path $HOME '.video-creator-install-backups'
$stamp = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8)
function Get-SkillParent([string]$Name) {
    if ($Name -eq 'Antigravity') {
        return (Resolve-Path -LiteralPath $SkillsDirectory).Path
    }
    $hostDir = if ($Name -eq 'Codex') { '.agents\skills' } else { '.claude\skills' }
    return (Join-Path $base $hostDir)
}
function Assert-OrdinaryDirectory([string]$Path) {
    $item = Get-Item -LiteralPath $Path -Force
    if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw "Refusing to operate on non-directory or linked path: $Path"
    }
}
function Assert-SkillIdentity([string]$Path) {
    Assert-OrdinaryDirectory $Path
    $descriptor = Join-Path $Path 'SKILL.md'
    if (-not (Test-Path -LiteralPath $descriptor -PathType Leaf)) { throw "Not a Video Creator installation: $Path" }
    $item = Get-Item -LiteralPath $descriptor -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Refusing linked descriptor: $descriptor" }
    if (-not (Select-String -LiteralPath $descriptor -Pattern '^name:\s*video-creator\s*$' -Quiet)) {
        throw "Not a Video Creator installation: $Path"
    }
}
if ($Uninstall) {
    foreach ($name in $agents) {
        $parent = Get-SkillParent $name
        $target = Join-Path $parent 'video-creator'
        if (-not (Test-Path -LiteralPath $target)) { Write-Host "$name not installed: $target"; continue }
        Assert-OrdinaryDirectory $parent
        Assert-SkillIdentity $target
        New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
        Assert-OrdinaryDirectory $backupRoot
        $backup = Join-Path $backupRoot ($stamp + '-' + $name + '-uninstalled')
        Move-Item -LiteralPath $target -Destination $backup
        Write-Host "$name uninstalled; recoverable backup: $backup"
    }
    Write-Host 'Projects, preferences, models and runtimes were not modified.'
    return
}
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
    'scripts\preview-frame-audit.mjs',
    'scripts\lib\frame-audit.mjs',
    'scripts\native-api.mjs',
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
    'references\styles\cinematic-world.md',
    'references\world-production.md',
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
    'scripts\styles\cinematic-world\backend.mjs',
    'scripts\styles\cinematic-world\kit.js',
    'scripts\styles\cinematic-world\host.html',
    'scripts\styles\cinematic-world\world.css',
    'scripts\styles\cinematic-world\vendor\three-r170.cjs',
    'scripts\styles\cinematic-world\vendor\natural-earth-land-50m.topo.json',
    'scripts\world-proof.mjs',
    'scripts\thumbnail.mjs',
    'scripts\review-packet.mjs',
    'scripts\lib\review-packet.mjs',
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
Assert-OrdinaryDirectory $source
foreach ($dir in (Get-ChildItem -LiteralPath $source -Directory -Recurse -Force)) {
    Assert-OrdinaryDirectory $dir.FullName
}
$sourceFiles = @(Get-ChildItem -LiteralPath $source -File -Recurse -Force | Where-Object {
    $rel = $_.FullName.Substring($source.Length).TrimStart('\','/') -replace '\\','/'
    ($IncludeDeveloperTests -or $rel -notmatch '^scripts/tests(/|$)') -and
    $rel -notmatch '(^|/)(__pycache__|\.pytest_cache)(/|$)' -and
    $rel -notmatch '\.py[co]$'
})
$sourceHashes = @{}
foreach ($file in $sourceFiles) {
    if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Unexpected linked source: $($file.FullName)" }
    $rel = $file.FullName.Substring($source.Length).TrimStart('\','/')
    $sourceHashes[$rel] = (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash
}
# Record source identity separately from the copied package. Unknown for ZIP installs.
$originCommit = $null
if ((Test-Path -LiteralPath (Join-Path $PSScriptRoot '.git')) -and (Get-Command git -ErrorAction SilentlyContinue)) {
    $head = @(& git -C $PSScriptRoot rev-parse HEAD 2>$null)
    if ($LASTEXITCODE -eq 0 -and $head.Count -eq 1 -and $head[0] -match '^[0-9a-f]{40}$') {
        $changes = @(& git -C $PSScriptRoot status --porcelain --untracked-files=all -- skills/video-creator 2>$null)
        if ($LASTEXITCODE -eq 0 -and $changes.Count -eq 0) { $originCommit = $head[0] }
    }
}
$identityFiles = @($sourceHashes.Keys | Sort-Object | ForEach-Object {
    @{ path = ($_ -replace '\\','/'); sha256 = $sourceHashes[$_].ToLowerInvariant() }
})
$identity = @{ schema = 'video-creator.install-identity'; version = 1; skill_version = $version; origin_commit = $originCommit; files = $identityFiles }
$installed = @()
foreach ($name in $agents) {
    $parent = Get-SkillParent $name
    $target = Join-Path $parent 'video-creator'
    New-Item -ItemType Directory -Path $parent -Force | Out-Null
    Assert-OrdinaryDirectory $parent
    if (Test-Path -LiteralPath $target) { Assert-SkillIdentity $target }
    $staged = Join-Path $parent ('.vc-stage-' + $stamp)
    $backup = Join-Path $backupRoot ($stamp + '-' + $name + '-' + $Scope)
    $movedOld = $false
    try {
        New-Item -ItemType Directory -Path $staged | Out-Null
        foreach ($rel in $sourceHashes.Keys) {
            $dest = Join-Path $staged $rel
            New-Item -ItemType Directory -Path (Split-Path -Parent $dest) -Force | Out-Null
            Copy-Item -LiteralPath (Join-Path $source $rel) -Destination $dest
        }
        $stagedFiles = @(Get-ChildItem -LiteralPath $staged -File -Recurse -Force)
        if ($stagedFiles.Count -ne $sourceFiles.Count) { throw 'Staged package file count mismatch' }
        foreach ($rel in $sourceHashes.Keys) {
            $p = Join-Path $staged $rel
            if (-not (Test-Path -LiteralPath $p -PathType Leaf)) { throw "Missing copied file: $rel" }
            if ((Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $sourceHashes[$rel]) {
                throw "Copied file hash mismatch: $rel"
            }
        }
        # Only after the copied source has passed the existing byte-for-byte checks.
        $identityPath = Join-Path $staged '.install-identity.json'
        if (Test-Path -LiteralPath $identityPath) { throw 'Source package contains reserved installation identity file' }
        [IO.File]::WriteAllText($identityPath, ($identity | ConvertTo-Json -Depth 6), [Text.UTF8Encoding]::new($false))
        if (Test-Path -LiteralPath $target) {
            New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
            Assert-OrdinaryDirectory $backupRoot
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
    Write-Host "$name installed: $target ($version, $($sourceFiles.Count) files)"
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
) {
        $changes = @(& git -C $PSScriptRoot status --porcelain --untracked-files=all -- skills/video-creator 2>$null)
        if ($LASTEXITCODE -eq 0 -and $changes.Count -eq 0) { $originCommit = $head[0] }
    }
}
$identityFiles = @($sourceHashes.Keys | Sort-Object | ForEach-Object {
    @{ path = ($_ -replace '\\','/'); sha256 = $sourceHashes[$_].ToLowerInvariant() }
})
$identity = @{ schema = 'video-creator.install-identity'; version = 1; skill_version = $version; origin_commit = $originCommit; files = $identityFiles }
$installed = @()
foreach ($name in $agents) {
    $parent = Get-SkillParent $name
    $target = Join-Path $parent 'video-creator'
    New-Item -ItemType Directory -Path $parent -Force | Out-Null
    Assert-OrdinaryDirectory $parent
    if (Test-Path -LiteralPath $target) { Assert-SkillIdentity $target }
    $staged = Join-Path $parent ('.vc-stage-' + $stamp)
    $backup = Join-Path $backupRoot ($stamp + '-' + $name + '-' + $Scope)
    $movedOld = $false
    try {
        New-Item -ItemType Directory -Path $staged | Out-Null
        foreach ($rel in $sourceHashes.Keys) {
            $dest = Join-Path $staged $rel
            New-Item -ItemType Directory -Path (Split-Path -Parent $dest) -Force | Out-Null
            Copy-Item -LiteralPath (Join-Path $source $rel) -Destination $dest
        }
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
            Assert-OrdinaryDirectory $backupRoot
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
    Write-Host "$name installed: $target ($version, $($sourceFiles.Count) files)"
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
