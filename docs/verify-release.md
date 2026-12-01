# Verifying a release

Do this before you install an update.

Nexio checks `kaffeindecaf/Nexio` for a newer stable release in the background after startup. It uses the browser's proxy configuration and sends neither browsing cookies nor credentials with the check. You can also use **Settings → About → Check for updates**. When Nexio can verify the release manifest with its packaged public key, **Download update** verifies the package size and digest before saving it. Use a local downloads folder and a new file name. An unsigned release or a build without a trusted key offers **View release**. For packages downloaded from the release page, use the steps below.

1. From the release page, download the asset you want plus `SHA256SUMS` and `SHA256SUMS.asc`.
2. Get the release public key and confirm its fingerprint through a channel the maintainers control before you import it.
3. In the download folder, run:

```sh
gpg --verify SHA256SUMS.asc SHA256SUMS
sha256sum --check --ignore-missing --strict SHA256SUMS
```

Only continue if GPG reports a valid signature from the expected key and your asset is marked `OK`.

Signed releases also publish `update-manifest.json` and `update-manifest.json.asc`. The manifest records the release version, package sizes, and the same SHA-256 digests by package type. Use `gpg --verify update-manifest.json.asc update-manifest.json` to verify the version and digest together.

On Windows, check the installer's signature in PowerShell 7. Expect `Valid` and compare the second line with the SHA-256 certificate fingerprint published by the maintainers for that release.

```powershell
$signature = Get-AuthenticodeSignature .\Nexio-Setup.exe
$signature.Status
if ($signature.Status -eq 'Valid') {
    $signature.SignerCertificate.GetCertHashString([Security.Cryptography.HashAlgorithmName]::SHA256)
}
```

Close Nexio before running the new installer with the same installation scope on Windows, or replacing the AppImage or extracted program files on Linux. An in-place upgrade under the same OS account and profile keeps browser settings, browsing data, persistent cookies, and the OS-encrypted password vault in the existing profile directory. If the executable path changed on Linux, run the [desktop integration script](linux.md) again.
