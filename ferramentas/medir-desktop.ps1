param(
    [Parameter(Mandatory = $true)][int]$RootProcessId,
    [Parameter(Mandatory = $true)][string]$Scenario,
    [ValidateRange(3, 60)][int]$Seconds = 10
)
$ErrorActionPreference = 'Stop'
function Get-Sample {
    $all = Get-CimInstance -ClassName Win32_Process -Property ProcessId,ParentProcessId,Name
    if (-not ($all | Where-Object ProcessId -eq $RootProcessId)) {
        throw 'O processo principal encerrou durante a coleta.'
    }
    $children = $all | Group-Object -AsHashTable -Property ParentProcessId -AsString
    $pending = [Collections.Generic.Queue[int]]::new()
    $visited = [Collections.Generic.HashSet[int]]::new()
    $pending.Enqueue($RootProcessId)
    while ($pending.Count) {
        $current = $pending.Dequeue()
        if ($visited.Add($current)) {
            foreach ($child in $children[[string]$current]) {
                $pending.Enqueue([int]$child.ProcessId)
            }
        }
    }
    $counters = Get-CimInstance -ClassName Win32_PerfRawData_PerfProc_Process |
        Where-Object { $visited.Contains([int]$_.IDProcess) }
    $cpu = [Collections.Generic.Dictionary[int,double]]::new()
    foreach ($id in $visited) {
        $process = Get-Process -Id $id -ErrorAction SilentlyContinue
        if ($process -and $null -ne $process.CPU) { $cpu[$id] = [double]$process.CPU }
    }
    [pscustomobject]@{
        Count = $visited.Count
        CountedMemory = @($counters).Count
        PrivateResident = ($counters | Measure-Object WorkingSetPrivate -Sum).Sum
        Cpu = $cpu
    }
}

$clock = [Diagnostics.Stopwatch]::StartNew()
$first = Get-Sample
Start-Sleep -Seconds $Seconds
$last = Get-Sample
$elapsed = $clock.Elapsed.TotalSeconds
$cpuSeconds = 0.0
foreach ($id in $last.Cpu.Keys) {
    if ($first.Cpu.ContainsKey($id)) {
        $cpuSeconds += [Math]::Max(0.0, $last.Cpu[$id] - $first.Cpu[$id])
    }
}
[pscustomobject]@{
    Scenario = $Scenario
    Seconds = [Math]::Round($elapsed, 2)
    InitialResidents = $first.Count
    FinalResidents = $last.Count
    MeasuredMemoryProcesses = $last.CountedMemory
    PrivateWorkingSetMiB = [Math]::Round($last.PrivateResident / 1MB, 1)
    CpuCorePercent = [Math]::Round(100 * $cpuSeconds / $elapsed, 2)
    CpuProcessSetStable = $first.Cpu.Count -eq $last.Cpu.Count -and
        @($first.Cpu.Keys | Where-Object { -not $last.Cpu.ContainsKey($_) }).Count -eq 0
} | ConvertTo-Json
