# Install per-user links only. Run from a PC checkout with the engine already installed.
[CmdletBinding()]
param([switch]$StartAtSignIn)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$bin = Join-Path $root '.runtime'
if (-not (Test-Path -LiteralPath (Join-Path $bin 'EngineJob.exe'))) { throw 'Install the PC engine first.' }
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$program = Join-Path $bin 'GosterMovies.exe'
$icon = Join-Path $bin 'GosterMovies.ico'
& $node (Join-Path $PSScriptRoot 'windows-icon.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Could not build the GosterMovies icon with Chrome.' }
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
& $compiler /nologo /optimize+ /platform:x64 /target:winexe /reference:System.Windows.Forms.dll "/win32icon:$icon" "/out:$program" (Join-Path $PSScriptRoot 'WindowsLauncher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Could not compile the GosterMovies launcher.' }
[IO.File]::WriteAllText((Join-Path $bin 'node-path.txt'),$node)
$shell = New-Object -ComObject WScript.Shell
function Install-GosterMoviesLink([string]$Folder,[string]$Name,[string]$Arguments) {
    $path = Join-Path $Folder ($Name + '.lnk')
    $shortcut = $shell.CreateShortcut($path)
    if ((Test-Path -LiteralPath $path) -and ($shortcut.TargetPath -ne $program)) {
        throw "An unrelated shortcut already uses $path"
    }
    $shortcut.TargetPath = $program
    $shortcut.WorkingDirectory = $root
    $shortcut.IconLocation = "$icon,0"
    $shortcut.Description = $Name
    $shortcut.Arguments = $Arguments
    $shortcut.Save()
    if ($shell.CreateShortcut($path).TargetPath -ne $program) { throw 'Shortcut verification failed.' }
    Write-Output $path
}
Install-GosterMoviesLink ([Environment]::GetFolderPath('Programs')) 'GosterMovies' ''
if ($StartAtSignIn) {
    Install-GosterMoviesLink ([Environment]::GetFolderPath('Startup')) 'GosterMovies background host' '--background'
}
