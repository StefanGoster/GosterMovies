# Exercise real shell link metadata only inside this test's private temp folder.
$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $PSScriptRoot
. (Join-Path $source 'tools\home-shortcuts.ps1')
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$base = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$name = 'gm-links-' + [Guid]::NewGuid().ToString('N')
$temp = [IO.Path]::GetFullPath((Join-Path $base $name))
if ((Split-Path -Leaf $temp) -ne $name -or (Split-Path -Parent $temp) -ne $base.TrimEnd('\')) { throw 'Unexpected test path' }
$programs = Join-Path $temp 'Mock Programs'
$wallpaper = Join-Path $programs 'Goster Home Wallpaper.lnk'
$runtime = Join-Path $temp '.runtime'
$folder = New-Item -Path $temp -ItemType Directory
try {
    New-Item -Path $programs,$runtime -ItemType Directory | Out-Null
    $shell = New-Object -ComObject WScript.Shell
    function New-FixtureLink([string]$Title,[string]$Options) {
        $link = $shell.CreateShortcut((Join-Path $programs ($Title + '.lnk')))
        $link.TargetPath = $node
        $link.WorkingDirectory = $temp
        $link.Arguments = $Options
        $link.Save()
    }
    function Invoke-LinkTest {
        Install-GosterHomeLinks -Programs $programs -Root $temp -Node $node -Registered $true -Native $true | Out-Null
    }
    $desk = '"' + (Join-Path $temp 'tools\launch.mjs') + '" --app --desktop'
    $wall = '"' + (Join-Path $temp 'tools\home-wallpaper.mjs') + '" '
    $primary = Join-Path $programs 'Goster Home.lnk'
    $iconFile = Join-Path $runtime 'GosterHomeVista.ico'
    & $node --input-type=module -e "import {homeIcon} from './tools/home-icon.mjs';import {writeFileSync} from 'node:fs';writeFileSync(process.argv[1],homeIcon());" $iconFile
    if ($LASTEXITCODE -ne 0) { throw 'Missing shortcut icon.' }
    New-FixtureLink 'Goster Home' 'other'
    New-FixtureLink 'Goster Home Desk' $desk
    New-FixtureLink 'Goster Home Library' $desk
    New-FixtureLink 'Goster Home Restore' ($wall + 'restore')
    New-FixtureLink 'Goster Home Wallpaper' ($wall + 'apply')
    $collision = $false
    try { Invoke-LinkTest } catch { if ($_.Exception.Message -notlike 'An unrelated shortcut*') { throw }; $collision = $true }
    if (-not $collision -or -not (Test-Path -LiteralPath $wallpaper)) { throw 'Expected a safe preflight failure' }
    Rename-Item -LiteralPath $primary -NewName 'Unrelated.lnk'
    Invoke-LinkTest
    $names = @(Get-ChildItem -LiteralPath $programs -Filter 'Goster Home*.lnk')
    if ($names.Count -ne 1 -or $names[0].FullName -ne $primary -or -not [HomeShortcut]::Wallpaper($primary,$false)) { throw 'Expected one desktop shortcut' }
    $entry = $shell.CreateShortcut($primary)
    if ($entry.Arguments -or $entry.TargetPath -ne (Join-Path $runtime 'GosterHome.exe') -or $entry.IconLocation -ne "$iconFile,0") { throw 'Invalid application' }
    $backup = @(Get-ChildItem -LiteralPath $runtime -Directory -Filter 'prior-links-*')
    if ($backup.Count -ne 1 -or @(Get-ChildItem -LiteralPath $backup[0].FullName -File -Filter '*.lnk').Count -ne 4) { throw 'Missing originals' }
    $before = Get-FileHash -LiteralPath $primary,$entry.TargetPath|Select-Object -ExpandProperty Hash
    Invoke-LinkTest
    $after = Get-FileHash -LiteralPath $primary,$entry.TargetPath|Select-Object -ExpandProperty Hash
    if ((Compare-Object $before $after) -or @(Get-ChildItem -LiteralPath $runtime -Directory -Filter 'prior-links-*').Count -ne 1) { throw 'Repeated install rewrote shortcuts' }
    $other = $shell.CreateShortcut((Join-Path $programs 'Unrelated.lnk'))
    if ($other.Arguments -ne 'other') { throw 'Unexpected shortcut change' }
    New-FixtureLink 'Goster Home Restore' 'custom'
    Invoke-LinkTest
    if ($shell.CreateShortcut((Join-Path $programs 'Goster Home Restore.lnk')).Arguments -ne 'custom') { throw 'Unrelated legacy link changed' }
    $independent = Join-Path $temp 'Library only'
    New-Item -Path $independent -ItemType Directory | Out-Null
    Install-GosterHomeLinks -Programs $independent -Root $temp -Node $node -Registered $false -Native $false | Out-Null
    if (@(Get-ChildItem -LiteralPath $independent -Filter '*.lnk').Count -ne 1) { throw 'Unexpected wallpaper link' }
    'Windows shortcut migration, application ID, one entry with tray identity, collision protection, backup and repeat install passed.'
} finally {
    $path = (Resolve-Path -LiteralPath $folder.FullName).Path
    if ($path -eq $temp -and (Split-Path -Leaf $path) -eq $name -and (Split-Path -Parent $path) -eq $base.TrimEnd('\')) {
        Remove-Item -LiteralPath $path -Recurse -Force
    }
}
