param(
  [switch]$WithBackend,
  [switch]$WithoutBackend
)

$ErrorActionPreference = 'Stop'
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$FrontendDir = Join-Path $RootDir 'frontend'
$BackendDir = Join-Path $RootDir 'backend'

if (-not (Test-Path (Join-Path $FrontendDir 'package.json'))) {
  Write-Error "Folder frontend/package.json tidak ditemukan di $FrontendDir"
  exit 1
}

if (-not (Test-Path (Join-Path $FrontendDir 'node_modules'))) {
  Write-Host '[Digilib UIM] Menginstal dependensi frontend...' -ForegroundColor Yellow
  Push-Location $FrontendDir
  try {
    npm install
  } finally {
    Pop-Location
  }
}

$backendJob = $null
$shouldStartBackend = (-not $WithoutBackend) -and (Test-Path (Join-Path $BackendDir 'main.py'))
if ($shouldStartBackend) {
  $pythonCmd = Get-Command python -ErrorAction SilentlyContinue
  if ($pythonCmd) {
    Write-Host '[Digilib UIM] Menjalankan Backend API & Database SQLite (port 8000)...' -ForegroundColor Cyan
    $backendJob = Start-Job -ScriptBlock {
      param($dir)
      Set-Location $dir
      python -m uvicorn main:app --host 0.0.0.0 --port 8000
    } -ArgumentList $BackendDir
  } elseif ($WithBackend) {
    Write-Warning 'Python tidak ditemukan di PATH; Backend API port 8000 dilewati.'
  }
}

Write-Host '[Digilib UIM] Menjalankan Frontend React + Vite...' -ForegroundColor Green
Push-Location $FrontendDir
try {
  npm run dev
} finally {
  Pop-Location
  if ($backendJob) {
    Stop-Job $backendJob -ErrorAction SilentlyContinue
    Remove-Job $backendJob -ErrorAction SilentlyContinue
  }
}
