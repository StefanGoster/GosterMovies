<#
.SYNOPSIS
Creates a private GosterMovies HTTPS identity for a confirmed home network.
.EXAMPLE
./tools/setup-home-https.ps1 -Address $homeIPv4
.DESCRIPTION
Run once in PowerShell 7.4+ on Windows with the PC's current home IPv4
address. After restarting the host, open Cache & updates on the PC to pair.
This script never installs a trust anchor or changes the firewall.
#>
#Requires -Version 7.4
using namespace System.Security.Cryptography
using namespace System.Security.Cryptography.X509Certificates
using namespace System.Security.AccessControl
using namespace System.IO

[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Address,
    [string]$Directory = (Join-Path (Split-Path -Parent $PSScriptRoot) '.private')
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Run on the Windows PC that hosts GosterMovies.' }
$ip = [Net.IPAddress]::Parse($Address)
$octets = $ip.GetAddressBytes()
if ($octets.Length -ne 4 -or $ip.ToString() -cne $Address -or
    $octets[3] -in 0, 255 -or -not (
        $octets[0] -eq 10 -or
        ($octets[0] -eq 172 -and $octets[1] -ge 16 -and $octets[1] -le 31) -or
        ($octets[0] -eq 192 -and $octets[1] -eq 168)
    )) { throw 'Choose a private IPv4 host address.' }
$links = @(Get-NetIPAddress -IPAddress $Address -AddressFamily IPv4 -AddressState Preferred)
if ($links.Count -ne 1 -or $links[0].PrefixLength -ne 24) {
    throw 'Expected one local interface on the selected home /24.'
}
$profiles = @(Get-NetConnectionProfile -InterfaceIndex $links[0].InterfaceIndex)
if ($profiles.Count -ne 1 -or [string]::IsNullOrWhiteSpace($profiles[0].InstanceID)) {
    throw 'Could not identify a unique Windows network profile.'
}
$profileId = ([string]$profiles[0].InstanceID).ToLowerInvariant()
$profileHash = [Convert]::ToHexString([SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($profileId))).ToLowerInvariant()
$folder = [Directory]::CreateDirectory($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Directory))
if ($folder.Attributes -band [FileAttributes]::ReparsePoint) { throw 'Use a real private directory.' }
$names = 'home.cer', 'home.pem', 'home.key', 'home-device.json'
foreach ($name in $names) {
    if (Test-Path -LiteralPath (Join-Path $folder.FullName $name)) {
        throw 'An HTTPS identity already exists. Refusing to overwrite it.'
    }
}

# Restrict the files to the host user before writing the first byte.
$acl = [FileSecurity]::new()
$acl.SetAccessRuleProtection($true, $false)
$owner = [Security.Principal.WindowsIdentity]::GetCurrent().User
$acl.AddAccessRule([FileSystemAccessRule]::new($owner, 'FullControl', 'Allow'))
$created = [Collections.Generic.List[string]]::new()
function Write-HomeIdentityFile([string]$Name, [byte[]]$Bytes) {
    $file = [FileInfo]::new((Join-Path $folder.FullName $Name))
    $stream = [FileSystemAclExtensions]::Create(
        $file, [FileMode]::CreateNew, [FileSystemRights]::FullControl,
        [FileShare]::None, 4096, [FileOptions]::None, $acl)
    try {
        $created.Add($file.FullName)
        $stream.Write($Bytes, 0, $Bytes.Length)
        $stream.Flush($true)
    } finally { $stream.Dispose() }
}

$issuerKey = [RSA]::Create(3072)
$leafKey = [RSA]::Create(2048)
$issuer = $leaf = $null
try {
    $now = [DateTimeOffset]::UtcNow
    $start = $now.AddMinutes(-5)
    $label = 'GosterMovies Home ' + [Convert]::ToHexString([RandomNumberGenerator]::GetBytes(4))
    $sha = [HashAlgorithmName]::SHA256
    $padding = [RSASignaturePadding]::Pkcs1
    $root = [CertificateRequest]::new("CN=$label", $issuerKey, $sha, $padding)
    $root.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($true, $true, 0, $true))
    $root.CertificateExtensions.Add([X509KeyUsageExtension]::new([X509KeyUsageFlags]::KeyCertSign, $true))
    $keyId = [X509SubjectKeyIdentifierExtension]::new($root.PublicKey, $false)
    $root.CertificateExtensions.Add($keyId)
    $issuer = $root.CreateSelfSigned($start, $now.AddDays(366))

    $request = [CertificateRequest]::new("CN=$Address", $leafKey, $sha, $padding)
    $request.CertificateExtensions.Add([X509BasicConstraintsExtension]::new($false, $false, 0, $true))
    $request.CertificateExtensions.Add([X509KeyUsageExtension]::new(
        [X509KeyUsageFlags]::DigitalSignature -bor [X509KeyUsageFlags]::KeyEncipherment, $true))
    $eku = [OidCollection]::new()
    $null = $eku.Add([Oid]::new('1.3.6.1.5.5.7.3.1'))
    $request.CertificateExtensions.Add([X509EnhancedKeyUsageExtension]::new($eku, $false))
    $request.CertificateExtensions.Add([X509SubjectKeyIdentifierExtension]::new($request.PublicKey, $false))
    $request.CertificateExtensions.Add([X509AuthorityKeyIdentifierExtension]::CreateFromSubjectKeyIdentifier($keyId))
    $san = [SubjectAlternativeNameBuilder]::new()
    $san.AddIpAddress($ip)
    $request.CertificateExtensions.Add($san.Build())
    $leaf = $request.Create($issuer, $start, $now.AddDays(364), [RandomNumberGenerator]::GetBytes(16))

    # Only the leaf has a saved private key. No issuer signing key survives.
    Write-HomeIdentityFile 'home.cer' $issuer.RawData
    Write-HomeIdentityFile 'home.pem' ([Text.Encoding]::ASCII.GetBytes($leaf.ExportCertificatePem()))
    Write-HomeIdentityFile 'home.key' ([Text.Encoding]::ASCII.GetBytes($leafKey.ExportPkcs8PrivateKeyPem()))
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    $password = -join (1..24 | ForEach-Object { $alphabet[[RandomNumberGenerator]::GetInt32($alphabet.Length)] })
    $settings = @{ bind = $Address; password = $password; profile = $profileHash } | ConvertTo-Json -Compress
    Write-HomeIdentityFile 'home-device.json' ([Text.Encoding]::UTF8.GetBytes($settings))
    Write-Output 'Home HTTPS identity created. Restart GosterMovies and pair from Cache & updates on the PC.'
} catch {
    foreach ($path in $created) { Remove-Item -LiteralPath $path -ErrorAction SilentlyContinue }
    throw
} finally {
    if ($leaf) { $leaf.Dispose() }
    if ($issuer) { $issuer.Dispose() }
    $leafKey.Dispose()
    $issuerKey.Dispose()
}
