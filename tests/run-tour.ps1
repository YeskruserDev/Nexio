# Run the UI tour with a throwaway profile and save its log and screenshots.
param([string]$Steps = "$PSScriptRoot/tour.json", [string]$Name = "tour", [string]$Size = "1440x900")

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$out = Join-Path $PSScriptRoot "out/$Name"
New-Item -ItemType Directory -Force $out | Out-Null
$stepsJson = Get-Content -LiteralPath $Steps -Raw
if ($env:NEXIO_TOUR_PORT) {
    $port = [int]$env:NEXIO_TOUR_PORT
    if ($port -lt 1024 -or $port -ge 65535) { throw 'Choose a valid fixture port' }
    $stepsJson = $stepsJson.Replace('47123', 'NEXIO_TOUR_WEB_PORT').Replace('47124', 'NEXIO_TOUR_PROXY_PORT')
    $stepsJson = $stepsJson.Replace('NEXIO_TOUR_WEB_PORT', "$port").Replace('NEXIO_TOUR_PROXY_PORT', "$($port + 1)")
}
$serverArgs = @{
    FilePath = 'node'
    ArgumentList = ('"{0}"' -f (Join-Path $PSScriptRoot 'testserver.js'))
    PassThru = $true
}
if ($env:OS -eq 'Windows_NT') { $serverArgs.WindowStyle = 'Hidden' }

Push-Location $root
try {
    $electron = node -p "require('electron')" | Select-Object -Last 1
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $electron)) { throw 'Install Electron before running the tour' }
    $server = Start-Process @serverArgs
    Start-Sleep -Milliseconds 800
    if ($server.HasExited) { throw 'Test server could not start' }

    $env:EMI_PROFILE = Join-Path ([IO.Path]::GetTempPath()) ('nexio-tour-' + [guid]::NewGuid())
    $env:EMI_DEBUG = '1'
    $env:EMI_SHOTS = $out
    $env:EMI_SIZE = $Size
    $env:EMI_SHOT_DELAY = '4500'
    $env:EMI_STEPS = $stepsJson
    $browser = Start-Process $electron -ArgumentList '.' -PassThru -RedirectStandardOutput "$out/log.txt" -RedirectStandardError "$out/err.txt"
    if ($env:OS -eq 'Windows_NT') { $null = $browser.Handle }
    if (!$browser.WaitForExit(300000)) { throw 'Browser tour timed out' }
    "shots: " + (Get-ChildItem "$out/*.png").Count
    Get-Content "$out/log.txt" | Select-String 'error|uncaught|TOUR-END|warn' | Select-Object -First 40
    Get-Content "$out/err.txt" | Select-String 'error' | Select-Object -First 10
    if ($browser.ExitCode -ne 0 -or (Select-String -Path "$out/log.txt" -Pattern 'step error' -Quiet)) {
        throw "Browser tour failed (exit $($browser.ExitCode)). See $out."
    }
} finally {
    if ($browser -and !$browser.HasExited) { Stop-Process -Id $browser.Id -Force }
    if ($server -and !$server.HasExited) { Stop-Process -Id $server.Id -Force }
    Remove-Item Env:EMI_PROFILE, Env:EMI_DEBUG, Env:EMI_SHOTS, Env:EMI_SIZE, Env:EMI_SHOT_DELAY, Env:EMI_STEPS -ErrorAction SilentlyContinue
    Pop-Location
}
