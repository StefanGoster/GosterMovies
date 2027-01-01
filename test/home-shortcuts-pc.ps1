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
    New-FixtureLink 'Goster Home' ($wall + 'apply')
    New-FixtureLink 'Goster Home Desk' $desk
    New-FixtureLink 'Goster Home Restore' ($wall + 'restore')
    New-FixtureLink 'Goster Home Wallpaper' 'other'
    $collision = $false
    try { Invoke-LinkTest } catch { if ($_.Exception.Message -notlike 'An unrelated shortcut*') { throw }; $collision = $true }
    if (-not $collision -or (Test-Path (Join-Path $programs 'Goster Home Library.lnk'))) { throw 'Expected a safe preflight failure' }
    Rename-Item -LiteralPath $wallpaper -NewName 'Unrelated.lnk'
    Invoke-LinkTest
    $names = @(Get-ChildItem -LiteralPath $programs -Filter 'Goster Home*.lnk')
    if ($names.Count -ne 3 -or -not [HomeShortcut]::Wallpaper($wallpaper,$false)) { throw 'Expected exactly three distinct shortcuts' }
    $icons = @($names | ForEach-Object { $shell.CreateShortcut($_.FullName).IconLocation } | Sort-Object -Unique)
    if ($icons.Count -ne 3) { throw 'Each shortcut should have its own icon' }
    $before = @($names | Get-FileHash | Select-Object -ExpandProperty Hash)
    Invoke-LinkTest
    $after = @($names | Get-FileHash | Select-Object -ExpandProperty Hash)
    if ((Compare-Object $before $after) -or @(Get-ChildItem -LiteralPath $runtime -Directory).Count -ne 1) { throw 'Repeated install rewrote shortcuts' }
    $other = $shell.CreateShortcut((Join-Path $programs 'Unrelated.lnk'))
    if ($other.Arguments -ne 'other') { throw 'Unexpected shortcut change' }
    $independent = Join-Path $temp 'Library only'
    New-Item -Path $independent -ItemType Directory | Out-Null
    Install-GosterHomeLinks -Programs $independent -Root $temp -Node $node -Registered $false -Native $false | Out-Null
    if (@(Get-ChildItem -LiteralPath $independent -Filter '*.lnk').Count -ne 1) { throw 'Unexpected wallpaper link' }
    'Windows shortcut migration, application ID, icon separation, collision protection, backup and repeat install passed.'
} finally {
    $path = (Resolve-Path -LiteralPath $folder.FullName).Path
    if ($path -eq $temp -and (Split-Path -Leaf $path) -eq $name -and (Split-Path -Parent $path) -eq $base.TrimEnd('\')) {
        Remove-Item -LiteralPath $path -Recurse -Force
    }
}
