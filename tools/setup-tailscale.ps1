#Requires -Version 7.4
# Set up a private Serve endpoint without changing router or firewall policy.
# Only the current PC account can read the generated app credential.
using namespace System.Security.Cryptography
using namespace System.Security.AccessControl
using namespace System.IO
[CmdletBinding()]
param([switch]$ConfigureOnly)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Run on the Windows host.' }
$ts = Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'
if (!(Test-Path -LiteralPath $ts)) { throw 'Install Tailscale on the PC first.' }
$state = & $ts status --json | ConvertFrom-Json -AsHashtable
if ($LASTEXITCODE -or $state.BackendState -ne 'Running') { throw 'Sign into Tailscale first.' }
$name = $state.Self.DNSName.TrimEnd('.').ToLowerInvariant()
$user = $state.User[[string]$state.Self.UserID].LoginName
if (!$state.CurrentTailnet.MagicDNSEnabled -or $name -cnotmatch '^[a-z0-9-]+\.[a-z0-9.-]+\.ts\.net$' -or
    $user -cnotmatch '^[\x21-\x7e]+$' -or !$user -or $state.Self.Tags.Count -or !$state.Self.ID) {
    throw 'Use a personal, untagged Tailscale PC with MagicDNS.'
}
$ownerHash = [Convert]::ToHexString([SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($user))).ToLowerInvariant()
$folder = [Directory]::CreateDirectory((Join-Path (Split-Path -Parent $PSScriptRoot) '.private'))
if ($folder.Attributes -band [FileAttributes]::ReparsePoint) { throw 'Use a real private directory.' }
$path = Join-Path $folder.FullName 'tailscale-device.json'
if (Test-Path -LiteralPath $path) {
    $existing = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
    if ($existing.host -cne $name -or $existing.ownerHash -cne $ownerHash -or $existing.pc -cne $state.Self.ID) {
        throw 'Existing private settings belong to a different PC or login. Review before replacing.'
    }
} else {
    if (Get-NetTCPConnection -LocalPort 18443 -State Listen -ErrorAction SilentlyContinue) {
        throw 'Port 18443 is already in use.'
    }
    $secret = [Convert]::ToBase64String([RandomNumberGenerator]::GetBytes(21)).Replace('+','-').Replace('/','_')
    $settings = @{host=$name; password=$secret; pc=$state.Self.ID; ownerHash=$ownerHash} | ConvertTo-Json -Compress
    $acl = [FileSecurity]::new()
    $acl.SetAccessRuleProtection($true,$false)
    $acl.AddAccessRule([FileSystemAccessRule]::new([Security.Principal.WindowsIdentity]::GetCurrent().User,'FullControl','Allow'))
    $stream = [FileSystemAclExtensions]::Create([FileInfo]::new($path),[FileMode]::CreateNew,[FileSystemRights]::FullControl,[FileShare]::None,4096,[FileOptions]::None,$acl)
    try { $stream.Write([Text.Encoding]::UTF8.GetBytes($settings)) } finally { $stream.Dispose() }
}
if ($ConfigureOnly) { Write-Output 'Private identity ready. Restart the idle host, then run this tool without -ConfigureOnly.'; return }
if ($state.CertDomains -notcontains $name) { throw 'Enable HTTPS Certificates on the Tailscale DNS page first.' }
$target = 'http://127.0.0.1:18443'
$probe = Invoke-WebRequest -Uri "$target/" -NoProxy -SkipHttpErrorCheck -TimeoutSec 3 -MaximumRedirection 0
if ($probe.StatusCode -ne 403 -or $probe.Headers['X-GosterMovies-Listener'] -notcontains 'private-device') {
    throw 'Start the new GosterMovies host before connecting Serve.'
}
$webKey = $name + ':443'
function Get-ServeConfiguration {
    $conf = & $ts serve status --json | ConvertFrom-Json -AsHashtable
    if ($LASTEXITCODE -or $null -eq $conf) { throw 'Cannot verify Serve configuration.' }
    if (($conf.AllowFunnel -and $conf.AllowFunnel[$webKey]) -or ($conf.TCP -and $conf.TCP['443']) -and
        (!$conf.TCP['443'].HTTPS -or $conf.Web[$webKey].Handlers['/'].Proxy -cne $target)) {
        throw 'Another service uses this port. Existing configuration was preserved.'
    }
    return $conf
}
$before = Get-ServeConfiguration
if (!$before.TCP -or !$before.TCP['443']) {
    & $ts serve --bg --https=443 --yes $target | Out-Null
    if ($LASTEXITCODE) { throw 'Could not start Tailscale Serve.' }
}
$after = Get-ServeConfiguration
if ($after.Web[$webKey].Handlers['/'].Proxy -cne $target) { throw 'Private route was not verified.' }
Write-Output 'Private HTTPS route configured. Open Cache & updates on the PC to pair your devices.'
