#!/usr/bin/env pwsh
Set-StrictMode -Version Latest
$port = 8000
$tcp = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
if (-not $tcp) { Write-Output "No process listening on port $port."; exit 0 }
$pids = $tcp | Select-Object -ExpandProperty OwningProcess -Unique
foreach ($pid in $pids) {
  try {
    Write-Output "Stopping PID $pid on :$port"
    Stop-Process -Id $pid -Force -ErrorAction Stop
  } catch {
    Write-Warning ("Could not stop PID {0}: {1}" -f $pid, $_.Exception.Message)
  }
}

# remove log if present
$log = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'uvicorn.log'
if (Test-Path $log) { Remove-Item $log -Force; Write-Output "Removed $log" }
