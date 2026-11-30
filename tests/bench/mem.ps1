# Sum the private working set of a browser's whole process tree.
# Roots: an explicit PID, and/or every process whose command line contains -Match.
param([int]$RootPid = 0, [string]$Match = '', [string]$Name = '')

$procs = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine
$roots = @()
if ($RootPid) { $roots += $RootPid }
if ($Match) { $roots += ($procs | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($Match) -and (!$Name -or $_.Name -eq $Name) }).ProcessId }
$tree = [System.Collections.Generic.HashSet[int]]::new()
$queue = [System.Collections.Generic.Queue[int]]::new()
foreach ($r in $roots) { if ($tree.Add($r)) { $queue.Enqueue($r) } }
while ($queue.Count) {
    $p = $queue.Dequeue()
    foreach ($c in $procs | Where-Object { $_.ParentProcessId -eq $p }) { if ($tree.Add([int]$c.ProcessId)) { $queue.Enqueue([int]$c.ProcessId) } }
}
$perf = Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $tree.Contains([int]$_.IDProcess) }
$bytes = ($perf | Measure-Object WorkingSetPrivate -Sum).Sum
[pscustomobject]@{ processes = $tree.Count; privateMB = [math]::Round($bytes / 1MB, 1) } | ConvertTo-Json -Compress
