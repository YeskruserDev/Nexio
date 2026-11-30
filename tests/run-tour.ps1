# Drives Nexio through tests/tour.json (or another steps file) with a throwaway profile,
# saves a screenshot per step in tests/out/<name>/ and prints every error the browser logged.
param([string]$Steps = "$PSScriptRoot\tour.json", [string]$Name = "tour", [string]$Size = "1440x900")
$root = Split-Path $PSScriptRoot -Parent
$out = "$PSScriptRoot\out\$Name"
New-Item -ItemType Directory -Force $out | Out-Null
$srv = Start-Process node -ArgumentList "`"$PSScriptRoot\testserver.js`"" -PassThru -WindowStyle Hidden
Start-Sleep -Milliseconds 800
$env:EMI_PROFILE = "$env:TEMP\nexio-test-" + [DateTime]::Now.Ticks
$env:EMI_DEBUG = '1'; $env:EMI_SHOTS = $out; $env:EMI_SIZE = $Size; $env:EMI_SHOT_DELAY = '4500'
$env:EMI_STEPS = Get-Content -Raw $Steps
$p = Start-Process "$root\node_modules\electron\dist\electron.exe" -ArgumentList "`"$root`"" -PassThru -RedirectStandardOutput "$out\log.txt" -RedirectStandardError "$out\err.txt"
$p.WaitForExit(300000) | Out-Null
Stop-Process -Id $srv.Id -Force -ErrorAction SilentlyContinue
Remove-Item Env:EMI_PROFILE, Env:EMI_DEBUG, Env:EMI_SHOTS, Env:EMI_SIZE, Env:EMI_SHOT_DELAY, Env:EMI_STEPS -ErrorAction SilentlyContinue
"shots: " + (Get-ChildItem "$out\*.png").Count
Get-Content "$out\log.txt" | Select-String -Pattern "error|Error|Uncaught|step error|TOUR-END|warn" | Select-Object -First 40
Get-Content "$out\err.txt" | Select-String -Pattern "Error|error" | Select-Object -First 10
if (!$p.HasExited) { throw "Nexio tour timed out" }
exit $p.ExitCode
