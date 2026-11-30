$root = Split-Path $PSScriptRoot -Parent
$out = Join-Path $root "tests/out/two-window-security"
New-Item -ItemType Directory -Force $out | Out-Null
$env:EMI_PROFILE = Join-Path $env:TEMP ("nexio-two-window-" + [guid]::NewGuid())
New-Item -ItemType Directory -Force $env:EMI_PROFILE | Out-Null
@{settings=@{splash=$false;adblock=$false}} | ConvertTo-Json -Compress | Set-Content -Encoding utf8 (Join-Path $env:EMI_PROFILE "emibroswer-data.json")
$server = Start-Process node -ArgumentList ('"' + (Join-Path $root "tests/testserver.js") + '"') -PassThru -WindowStyle Hidden
try {
  $p = Start-Process (Join-Path $root "node_modules/electron/dist/electron.exe") -ArgumentList ('"' + (Join-Path $root "tests/two-window-security.js") + '"') -PassThru -RedirectStandardOutput "$out/log.txt" -RedirectStandardError "$out/err.txt"
  if (!$p.WaitForExit(35000)) { Stop-Process -Id $p.Id -Force; throw "Fixture timed out" }
  Get-Content "$out/log.txt","$out/err.txt"
  if ($p.ExitCode) { exit $p.ExitCode }
  if (!(Select-String -Quiet -Path "$out/log.txt" -SimpleMatch "TWO-WINDOW-SECURITY-PASS")) { throw "Fixture did not finish" }
} finally { if (!$server.HasExited) { Stop-Process -Id $server.Id -Force } }
