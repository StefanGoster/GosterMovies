# Install per-user links only. Run from a PC checkout with the engine already installed.
[CmdletBinding()]
param([switch]$StartAtSignIn)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$bin = Join-Path $root '.runtime'
if (-not (Test-Path -LiteralPath (Join-Path $bin 'EngineJob.exe'))) { throw 'Install the PC engine first.' }
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$legacy = Join-Path $bin 'GosterMovies.exe'
$signature = Get-AuthenticodeSignature -LiteralPath $node
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'CN=OpenJS Foundation(,|$)') {
    throw 'Install a signed Node.js distribution from nodejs.org before setting up Windows shortcuts.'
}
$entry = Join-Path $PSScriptRoot 'launch.mjs'
if (-not (Test-Path -LiteralPath $entry -PathType Leaf)) { throw 'Missing application launcher.' }
$icon = Join-Path $bin 'GosterMovies.ico'
$homeIcon = Join-Path $bin 'GosterHome.ico'
if (-not (Test-Path -LiteralPath $icon -PathType Leaf) -or -not (Test-Path -LiteralPath $homeIcon -PathType Leaf)) {
    & $node (Join-Path $PSScriptRoot 'windows-icon.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Could not build the GosterMovies icon with Chrome.' }
}
$shell = New-Object -ComObject WScript.Shell
function Install-GosterMoviesLink([string]$Folder,[string]$Name,[string]$Mode) {
    $path = Join-Path $Folder ($Name + '.lnk')
    $shortcut = $shell.CreateShortcut($path)
    $arguments = '"' + $entry + '" ' + $Mode
    $ours = $shortcut.TargetPath -eq $legacy -or
        ($shortcut.TargetPath -eq $node -and $shortcut.Arguments -eq $arguments)
    if ((Test-Path -LiteralPath $path) -and -not $ours) {
        throw "An unrelated shortcut already uses $path"
    }
    $shortcut.TargetPath = $node
    $shortcut.WorkingDirectory = $root
    $shortcut.IconLocation = if ($Name -eq 'Goster Home') { "$homeIcon,0" } else { "$icon,0" }
    $shortcut.Description = $Name
    $shortcut.Arguments = $arguments
    $shortcut.WindowStyle = 7
    $shortcut.Save()
    $check = $shell.CreateShortcut($path)
    if ($check.TargetPath -ne $node -or $check.Arguments -ne $arguments -or $check.WorkingDirectory -ne $root) {
        throw 'Shortcut verification failed.'
    }
    Write-Output $path
}
Install-GosterMoviesLink ([Environment]::GetFolderPath('Programs')) 'GosterMovies' '--app'
Install-GosterMoviesLink ([Environment]::GetFolderPath('Programs')) 'Goster Home' '--app --desktop'
if ($StartAtSignIn) {
    Install-GosterMoviesLink ([Environment]::GetFolderPath('Startup')) 'GosterMovies background host' '--no-browser'
}
