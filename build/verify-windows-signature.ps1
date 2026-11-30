# made by kaffein your local tech furry dude
param(
    [Parameter(Mandatory)]
    [string[]]$Path,
    [Parameter(Mandatory)]
    [ValidatePattern('\A[0-9a-fA-F]{64}\z')]
    [string]$ExpectedSha256
)

$ErrorActionPreference = 'Stop'

foreach ($file in $Path) {
    $signature = Get-AuthenticodeSignature -LiteralPath $file
    if ($signature.Status -ne 'Valid') {
        throw "$($file): Authenticode status is $($signature.Status)"
    }

    $signerSha256 = $signature.SignerCertificate.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256)
    if ($signerSha256 -ne $ExpectedSha256) {
        throw "$($file): unexpected signing certificate ($signerSha256)"
    }
}
