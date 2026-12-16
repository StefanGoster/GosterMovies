# Official Windows x64 release. The checksums are pinned in source control so
# neither a replaced binary nor a changing 'latest' tag is trusted at install.
[CmdletBinding()]
param([switch]$IncludeGStreamer = $true)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or -not [Environment]::Is64BitOperatingSystem) {
    throw 'GosterMovies requires 64-bit Windows.'
}
$version = 'MatriX.152'
$bin = Join-Path (Split-Path -Parent $PSScriptRoot) '.runtime'
New-Item -Type Directory -Path $bin -Force | Out-Null
$digests = @{
    'TorrServer-windows-amd64.exe' = 'aaedd084184a25356f2c2b8aaaff411a3106f63919c8ff3203dd4b52a12b3d74'
}
if ($IncludeGStreamer) {
    $digests['TorrServer-gst-windows-amd64.exe'] = '608998b91c8e726987ea799d8b943c8c0a2092a83ee7674e5a2484b1a9e2ae82'
}
foreach ($asset in $digests.Keys) {
    $target = Join-Path $bin $asset
    if ((Test-Path -LiteralPath $target) -and (Get-FileHash -LiteralPath $target).Hash -eq $digests[$asset]) {
        Write-Host "$asset is installed and verified"
        continue
    }
    $download = "$target.$([Guid]::NewGuid()).tmp"
    try {
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/YouROK/TorrServer/releases/download/$version/$asset" -TimeoutSec 180 -OutFile $download
        if ((Get-FileHash -LiteralPath $download).Hash -ne $digests[$asset]) { throw "Checksum mismatch for $asset" }
        Move-Item -LiteralPath $download -Destination $target -Force
        Write-Host "Installed verified $asset $version"
    } finally {
        if (Test-Path -LiteralPath $download) { Remove-Item -LiteralPath $download }
    }
}
# Build the small lifetime and memory guard with Windows' built-in .NET compiler.
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$target = Join-Path $bin 'EngineJob.exe'
$source = Join-Path (Split-Path -Parent $PSScriptRoot) 'server/EngineJob.cs'
& $compiler /nologo /optimize+ /platform:x64 /target:exe "/out:$target" $source
if ($LASTEXITCODE -ne 0) { throw 'Windows engine guard compilation failed.' }
