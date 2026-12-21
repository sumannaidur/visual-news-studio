# Exercise real installation, upgrade and recoverable uninstallation in a temporary project.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$installer = Join-Path $repo 'install-skill.ps1'
$source = Join-Path $repo 'skills/video-creator'
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('vc-install-test-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
function Require([bool]$Ok,[string]$Message) { if (-not $Ok) { throw $Message } }
$previousPrefs = $env:VC_PREFERENCES
try {
    $env:VC_PREFERENCES = Join-Path $tmp 'preferences.json'
    $project = Join-Path $tmp 'project'
    $custom = Join-Path $tmp 'custom-skills'
    New-Item -ItemType Directory -Path $project,$custom | Out-Null
    $sentinel = Join-Path $project 'project-data.txt'
    $versionLine = Select-String -LiteralPath (Join-Path $source 'SKILL.md') -Pattern '^\s+version:\s*(.+)$' | Select-Object -First 1
    $expectedVersion = $versionLine.Matches[0].Groups[1].Value.Trim()
    Set-Content -LiteralPath $sentinel -Value 'preserve me'
    & $installer -Agent Both -Scope Project -ProjectPath $project -Economy
    $saved = Get-Content -LiteralPath $env:VC_PREFERENCES -Raw | ConvertFrom-Json
    Require ($saved.preferences.economy -eq $true) 'Economy initialization failed'
    & python -I (Join-Path $source 'scripts/preferences.py') set 'locale=en-IN' 'economy=false' | Out-Null
    Require ($LASTEXITCODE -eq 0) 'Cannot set test preferences'
    $targets = @((Join-Path $project '.agents/skills/video-creator'),(Join-Path $project '.claude/skills/video-creator'))
    foreach ($target in $targets) {
        Require (Test-Path (Join-Path $target 'SKILL.md')) 'Missing descriptor'
        $identity = Get-Content -LiteralPath (Join-Path $target '.install-identity.json') -Raw | ConvertFrom-Json
        Require ($identity.schema -eq 'video-creator.install-identity') 'Missing installation identity'
        Require ($identity.skill_version -eq $expectedVersion) 'Installed version does not match source descriptor'
        foreach ($row in $identity.files) {
            Require ((Get-FileHash -LiteralPath (Join-Path $target $row.path)).Hash.ToLowerInvariant() -eq $row.sha256) "Identity hash mismatch: $($row.path)"
        }
        Require (-not (Test-Path (Join-Path $target 'scripts/tests'))) 'Developer files leaked into production'
        foreach ($file in (Get-ChildItem -LiteralPath $source -File -Recurse -Force)) {
            $rel = $file.FullName.Substring($source.Length).TrimStart('\','/') -replace '\\','/'
            if ($rel -match '^scripts/tests/' -or $rel -match '(^|/)(__pycache__|\.pytest_cache)(/|$)' -or $rel -match '\.py[co]$') { continue }
            $installed = Join-Path $target $rel
            Require (Test-Path -LiteralPath $installed -PathType Leaf) "Missing $rel"
            Require ((Get-FileHash $installed).Hash -eq (Get-FileHash $file.FullName).Hash) "Changed $rel"
        }
    }
    & $installer -Agent Codex -Scope Project -ProjectPath $project -IncludeDeveloperTests
    Require (Test-Path (Join-Path $targets[0] 'scripts/tests/run_all.py')) 'Developer opt-in failed'
    & $installer -Agent Codex -Scope Project -ProjectPath $project
    Require (-not (Test-Path (Join-Path $targets[0] 'scripts/tests'))) 'Upgrade retained developer files'
    & $installer -Agent Both -Scope Project -ProjectPath $project -Uninstall
    & $installer -Agent Both -Scope Project -ProjectPath $project -Uninstall
    foreach ($target in $targets) { Require (-not (Test-Path $target)) 'Uninstall failed' }
    Require (Test-Path $sentinel) 'Uninstall damaged project data'
    & $installer -Agent Antigravity -SkillsDirectory $custom -Economy
    $saved = Get-Content -LiteralPath $env:VC_PREFERENCES -Raw | ConvertFrom-Json
    Require ($saved.preferences.economy -eq $true -and $saved.preferences.locale -eq 'en-IN') 'Economy update lost existing settings'
    Require (Test-Path (Join-Path $custom 'video-creator/SKILL.md')) 'Explicit custom installation failed'
    $customIdentity = Get-Content -LiteralPath (Join-Path $custom 'video-creator/.install-identity.json') -Raw | ConvertFrom-Json
    Require ($customIdentity.skill_version -eq $expectedVersion) 'Custom install version mismatch'
    foreach ($row in $customIdentity.files) {
        Require ((Get-FileHash -LiteralPath (Join-Path (Join-Path $custom 'video-creator') $row.path)).Hash.ToLowerInvariant() -eq $row.sha256) "Custom identity hash mismatch: $($row.path)"
    }
    Require (-not (Test-Path (Join-Path $custom 'video-creator/scripts/tests'))) 'Custom production install contains developer files'
    & $installer -Agent Antigravity -SkillsDirectory $custom -Uninstall
    Require (-not (Test-Path (Join-Path $custom 'video-creator'))) 'Custom uninstall failed'
    $foreign = Join-Path $custom 'video-creator'
    New-Item -ItemType Directory -Path $foreign | Out-Null
    Set-Content -LiteralPath (Join-Path $foreign 'SKILL.md') -Value 'name: other-skill'
    $refused = $false
    try { & $installer -Agent Antigravity -SkillsDirectory $custom -Uninstall } catch { $refused = $true }
    Require $refused 'Uninstall accepted a foreign skill'
    Require (Test-Path $foreign) 'Foreign directory removed'
    Write-Host 'Install, upgrade, developer opt-in, custom target, idempotent uninstall and identity protection passed.'
} finally {
    $env:VC_PREFERENCES = $previousPrefs
    Remove-Item -LiteralPath $tmp -Recurse -Force
}
