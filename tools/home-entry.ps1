# Create a GUI-only launcher and consolidate only links whose target,
# arguments and working directory all match this particular installation.
function Install-GosterHomeEntry {
    param([string]$Folder,[string]$Root,[string]$Node,[string]$Launch,[string]$Wall,$Shell)
    $ErrorActionPreference = 'Stop'
    $runtime = Join-Path $Root '.runtime'
    foreach ($f in $Root,$Folder,$runtime) {
        $base = Get-Item -LiteralPath $f -Force
        if (-not $base.PSIsContainer -or $base.FullName -ne $f -or ($base.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'A Goster Home folder is missing or linked.'
        }
    }
    $exe = Join-Path $runtime 'GosterHome.exe'
    $stamp = Join-Path $runtime 'GosterHome.build'
    $icon = Join-Path $runtime 'GosterHomeVista.ico'
    $main = Join-Path $Folder 'Goster Home.lnk'
    $legacy = @()
    $current = $false
    $tip = 'Open Goster Home. Hold Shift for Windows and dock controls without starting the wallpaper.'
    $approved = @{
        'Goster Home' = @($Launch,($Wall + 'apply'))
        'Goster Home Desk' = @($Launch)
        'Goster Home Wallpaper' = @(($Wall + 'apply'))
        'Goster Home Library' = @($Launch)
        'Goster Home Restore' = @(($Wall + 'restore'))
    }
    foreach ($name in $approved.Keys) {
        $path = Join-Path $Folder ($name + '.lnk')
        if (-not (Test-Path -LiteralPath $path)) { continue }
        $item = Get-Item -LiteralPath $path -Force
        if ($item.PSIsContainer -or $item.DirectoryName -ne $Folder -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Unexpected shortcut type at $path"
        }
        $lnk = $Shell.CreateShortcut($path)
        if ($path -eq $main -and $lnk.TargetPath -eq $exe -and -not $lnk.Arguments -and $lnk.WorkingDirectory -eq $Root) {
            $current = [HomeShortcut]::Wallpaper($path,$false) -and $lnk.IconLocation -eq "$icon,0" -and $lnk.Description -eq $tip
        } elseif ($lnk.TargetPath -ne $Node -or $lnk.WorkingDirectory -ne $Root -or $lnk.Arguments -notin $approved[$name]) {
            if ($path -eq $main) { throw "An unrelated shortcut already uses $path" }
            continue
        }
        if (-not ($path -eq $main -and $current)) {
            $legacy += [pscustomobject]@{Path=$path; Hash=(Get-FileHash -LiteralPath $path).Hash}
        }
    }
    $launchSource = Join-Path $PSScriptRoot 'HomeLauncher.cs'
    $signal = Join-Path (Split-Path -Parent $PSScriptRoot) 'server\HomeActivation.cs'
    $key = @($launchSource,$signal,$icon | ForEach-Object { (Get-FileHash -LiteralPath $_).Hash }) -join '.'
    $key += '.' + $Node
    $same = $false
    foreach ($name in $exe,$stamp,$icon) {
        if ((Test-Path -LiteralPath $name) -and ((Get-Item -LiteralPath $name -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Unexpected launcher link.'
        }
    }
    if ((Test-Path -LiteralPath $exe) -or (Test-Path -LiteralPath $stamp)) {
        if (-not (Test-Path -LiteralPath $exe -PathType Leaf) -or -not (Test-Path -LiteralPath $stamp -PathType Leaf)) { throw 'Unrecognized Goster Home launcher.' }
        $prior = @(Get-Content -LiteralPath $stamp -Encoding UTF8)
        if ($prior.Count -ne 2 -or $prior[1] -ne (Get-FileHash -LiteralPath $exe).Hash) { throw 'Preserved a different launcher.' }
        $same = $prior[0] -eq $key
    }
    if (-not $same) {
        $stage = New-Item -ItemType Directory -Path (Join-Path $runtime ('entry-' + [Guid]::NewGuid().ToString('N')))
        $file = Join-Path $stage.FullName 'runtime.txt'
        $output = Join-Path $stage.FullName 'GosterHome.exe'
        [IO.File]::WriteAllText($file,$Node)
        $compiler = Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
        & $compiler /nologo /platform:x64 /target:winexe /optimize+ /reference:System.Windows.Forms.dll "/resource:$file,runtime.txt" "/win32icon:$icon" "/out:$output" $launchSource $signal
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $output -PathType Leaf)) { throw 'Could not build the Goster Home launcher.' }
        $hash = (Get-FileHash -LiteralPath $output).Hash
        if (Test-Path -LiteralPath $exe) {
            Copy-Item -LiteralPath $exe -Destination (Join-Path $stage.FullName 'prior.exe')
            Copy-Item -LiteralPath $stamp -Destination (Join-Path $stage.FullName 'prior.build')
        }
        Copy-Item -LiteralPath $output -Destination $exe -Force
        if ((Get-FileHash -LiteralPath $exe).Hash -ne $hash) { throw 'Incorrect launcher copy.' }
        [IO.File]::WriteAllLines($stamp,[string[]]@($key,$hash))
    }
    if ($legacy.Count -gt 0) {
        $backup = (New-Item -ItemType Directory -Path (Join-Path $runtime ('prior-links-' + [Guid]::NewGuid().ToString('N')))).FullName
        foreach ($old in $legacy) {
            $copy = Join-Path $backup ([IO.Path]::GetFileName($old.Path))
            Copy-Item -LiteralPath $old.Path -Destination $copy
            if ((Get-FileHash -LiteralPath $copy).Hash -ne $old.Hash) { throw 'Backup mismatch. Preserving shortcuts.' }
        }
    }
    if (-not $current) {
        $link = $Shell.CreateShortcut($main)
        $link.TargetPath = $exe
        $link.Arguments = ''
        $link.WorkingDirectory = $Root
        $link.IconLocation = "$icon,0"
        $link.WindowStyle = 1
        $link.Description = $tip
        $link.Save()
        [void][HomeShortcut]::Wallpaper($main,$true)
    }
    $check = $Shell.CreateShortcut($main)
    if ($check.TargetPath -ne $exe -or $check.Arguments -or $check.WorkingDirectory -ne $Root -or $check.IconLocation -ne "$icon,0" -or
        -not [HomeShortcut]::Wallpaper($main,$false)) { throw 'Could not verify Goster Home. Original links preserved.' }
    foreach ($old in $legacy) {
        if ($old.Path -eq $main) { continue }
        $f = Get-Item -LiteralPath $old.Path -Force
        if ($f.DirectoryName -ne $Folder -or $f.Extension -ne '.lnk' -or ($f.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
            (Get-FileHash -LiteralPath $f.FullName).Hash -ne $old.Hash) { throw 'A shortcut changed during setup.' }
        Remove-Item -LiteralPath $f.FullName -ErrorAction Stop
    }
    Write-Output $main
}
