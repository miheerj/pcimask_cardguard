#!/usr/bin/env pwsh
Set-StrictMode -Version Latest
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$python = Join-Path $ScriptDir 'env\Scripts\python.exe'
if (-not (Test-Path $python)) {
  Write-Error "Backend virtualenv not found at $python. Create it with: python -m venv env"
  exit 1
}

$log = Join-Path $ScriptDir 'uvicorn.log'
if (Test-Path $log) { Remove-Item $log -Force }

Set-Location -Path $ScriptDir
# Use --app-dir to ensure the backend package is importable regardless of the parent cwd
## Use the module path 'main:app' and set --app-dir to the backend folder (where main.py lives)
$cmd = "& `"$python`" -m uvicorn main:app --app-dir `"$ScriptDir`" --host 127.0.0.1 --port 8000 2>&1 | Out-File -FilePath `"$log`" -Encoding utf8 -Append"

Write-Output "Starting backend using: $python (cwd: $ScriptDir)"
Start-Process -FilePath powershell.exe -ArgumentList '-NoProfile','-WindowStyle','Hidden','-Command', $cmd -PassThru | Out-Null
Write-Output "Backend start requested; logs will be written to $log (working dir set to backend)"
