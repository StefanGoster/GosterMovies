# Only Programs is changed. Keep in-place renames where possible so Windows
# can follow a prior pin. Never rewrite pinned-item databases or Startup.
function Install-GosterHomeLinks {
    param(
        [Parameter(Mandatory)][string]$Programs,
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][string]$Node,
        [Parameter(Mandatory)][bool]$Registered,
        [Parameter(Mandatory)][bool]$Native
    )
    $ErrorActionPreference = 'Stop'
    $folder = (Get-Item -LiteralPath $Programs).FullName
    $runtime = Join-Path $Root '.runtime'
    $launch = '"' + (Join-Path $Root 'tools\launch.mjs') + '" --app --desktop'
    $wall = '"' + (Join-Path $Root 'tools\home-wallpaper.mjs') + '" '
    $shell = New-Object -ComObject WScript.Shell
    if ($Native -and -not ('HomeShortcut' -as [type])) { Add-Type -Path (Join-Path $PSScriptRoot 'HomeShortcut.cs') }
    if ($Native -and $Registered) {
        . (Join-Path $PSScriptRoot 'home-entry.ps1')
        Install-GosterHomeEntry -Folder $folder -Root $Root -Node $Node -Launch $launch -Wall $wall -Shell $shell
        return
    }
    $plan = @(
        @{Name='Library'; Arguments=$launch; Icon='Library'; Tip='Browse movies, music and games in a window.'}
        if ($Registered) {
            @{Name='Wallpaper'; Arguments=($wall + 'apply'); Icon='Vista'; Tip='Run the wallpaper and dock on your desktop.'}
            @{Name='Restore'; Arguments=($wall + 'restore'); Icon='Restore'; Tip='Turn off Goster Home and restore your previous wallpaper and dock.'}
        }
    )
    # Validate the entire migration before renaming any link. Unrelated
    # legacy names are left alone. A collision at a new path stops setup.
    $existing = @{}
    foreach ($name in 'Goster Home', 'Goster Home Desk', 'Goster Home Wallpaper', 'Goster Home Library', 'Goster Home Restore') {
        $path = Join-Path $folder ($name + '.lnk')
        if (-not (Test-Path -LiteralPath $path)) { continue }
        $file = Get-Item -LiteralPath $path -Force
        if ($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Unexpected shortcut type at $path"
        }
        $link = $shell.CreateShortcut($path)
        if ($link.TargetPath -ne $Node -or $link.WorkingDirectory -ne $Root) { continue }
        foreach ($item in $plan) {
            $same = $name -eq ('Goster Home ' + $item.Name)
            $old = ($name -eq 'Goster Home Desk' -and $item.Name -eq 'Library') -or
                ($name -eq 'Goster Home' -and $item.Name -in 'Library','Wallpaper')
            if (($same -or $old) -and $link.Arguments -eq $item.Arguments) {
                if ($existing.ContainsKey($item.Name)) { throw "Two links point to $($item.Name). Both were preserved." }
                $existing[$item.Name] = $path
            }
        }
    }
    foreach ($item in $plan) {
        $item.Path = Join-Path $folder ('Goster Home ' + $item.Name + '.lnk')
        $item.Art = (Join-Path $runtime ('GosterHome' + $item.Icon + '.ico')) + ',0'
        $item.Native = $Native -and $item.Name -eq 'Wallpaper'
        $item.Current = $false
        $source = $existing[$item.Name]
        if ((Test-Path -LiteralPath $item.Path) -and $item.Path -ne $source) {
            throw "An unrelated shortcut already uses $($item.Path)"
        }
        if ($source -eq $item.Path) {
            $link = $shell.CreateShortcut($source)
            $identified = -not $item.Native -or [HomeShortcut]::Wallpaper($source,$false)
            $item.Current = $identified -and $link.IconLocation -eq $item.Art -and $link.Description -eq $item.Tip -and $link.WindowStyle -eq 7
        }
    }
    $backup = Join-Path $runtime ('prior-links-' + [Guid]::NewGuid().ToString('N'))
    foreach ($item in $plan) {
        $source = $existing[$item.Name]
        if ($source -and -not $item.Current) {
            if (-not (Test-Path -LiteralPath $backup)) { New-Item -Path $backup -ItemType Directory | Out-Null }
            Copy-Item -LiteralPath $source -Destination $backup -ErrorAction Stop
        }
    }
    foreach ($item in $plan) {
        $source = $existing[$item.Name]
        if (-not $item.Current) {
            if ($source -and $source -ne $item.Path) {
                Rename-Item -LiteralPath $source -NewName ([IO.Path]::GetFileName($item.Path))
            }
            $link = $shell.CreateShortcut($item.Path)
            $link.TargetPath = $Node
            $link.WorkingDirectory = $Root
            $link.Arguments = $item.Arguments
            $link.IconLocation = $item.Art
            $link.Description = $item.Tip
            $link.WindowStyle = 7
            $link.Save()
            if ($item.Native) { [void][HomeShortcut]::Wallpaper($item.Path,$true) }
        }
        $check = $shell.CreateShortcut($item.Path)
        if ($check.TargetPath -ne $Node -or $check.Arguments -ne $item.Arguments -or $check.WorkingDirectory -ne $Root -or
            $check.IconLocation -ne $item.Art -or $check.Description -ne $item.Tip -or
            ($item.Native -and -not [HomeShortcut]::Wallpaper($item.Path,$false))) {
            throw "Shortcut verification failed for $($item.Name)."
        }
        Write-Output $item.Path
    }
}
