$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms

function Refresh-EnvPath {
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  $combined = @($machine, $user) -join ';'
  $parts = $combined -split ';' | Where-Object { $_ -and $_.Trim() -ne '' } | Select-Object -Unique
  $env:Path = $parts -join ';'
}

function Show-ErrorDialog([string]$text) {
  [System.Windows.Forms.MessageBox]::Show(
    $text,
    'FullClips',
    [System.Windows.Forms.MessageBoxButtons]::OK,
    [System.Windows.Forms.MessageBoxIcon]::Error
  ) | Out-Null
}

function Find-Browser {
  $candidates = @(
    "$env:ProgramFiles(x86)\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles(x86)\Google\Chrome\Application\chrome.exe",
    "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
  )
  foreach ($p in $candidates) {
    if ($p -and (Test-Path $p)) { return $p }
  }
  return $null
}

function Test-ServerReady([string]$healthUrl) {
  try {
    $resp = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 2
    return ($resp.StatusCode -eq 200)
  } catch {
    return $false
  }
}

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
Refresh-EnvPath

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Show-ErrorDialog "No se encontró Node.js en este equipo.`n`nEjecuta 'Instalar FullClips.cmd' dentro de:`n$root"
  exit 1
}

if (-not (Test-Path (Join-Path $root 'node_modules')) -or -not (Test-Path (Join-Path $root 'web\dist\index.html'))) {
  Show-ErrorDialog "FullClips aún no está compilado o faltan dependencias.`n`nHaz doble clic en 'Instalar FullClips.cmd' dentro de:`n$root"
  exit 1
}

$port = if ($env:PORT) { $env:PORT } else { '5173' }
$appUrl = "http://127.0.0.1:$port"
$healthUrl = "$appUrl/api/health"

$cacheDir = Join-Path $root '.cache'
if (-not (Test-Path $cacheDir)) { New-Item -ItemType Directory -Path $cacheDir -Force | Out-Null }

$serverProc = $null
$startedHere = $false

if (-not (Test-ServerReady $healthUrl)) {
  $outLog = Join-Path $cacheDir 'app-server.log'
  $errLog = Join-Path $cacheDir 'app-server.err.log'
  $serverProc = Start-Process -FilePath $nodeCmd.Source `
    -ArgumentList @('server/index.mjs') `
    -WorkingDirectory $root `
    -WindowStyle Hidden `
    -RedirectStandardOutput $outLog `
    -RedirectStandardError $errLog `
    -PassThru
  $startedHere = $true

  $ready = $false
  for ($i = 0; $i -lt 50; $i++) {
    if ($serverProc.HasExited) { break }
    if (Test-ServerReady $healthUrl) { $ready = $true; break }
    Start-Sleep -Milliseconds 300
  }

  if (-not $ready) {
    $tail = ''
    if (Test-Path $errLog) { $tail = (Get-Content $errLog -Tail 8 -ErrorAction SilentlyContinue) -join "`n" }
    Show-ErrorDialog "No se pudo iniciar el servidor local de FullClips.`n`n$tail"
    if ($serverProc -and -not $serverProc.HasExited) {
      Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue
    }
    exit 1
  }
}

$browser = Find-Browser
if (-not $browser) {
  Start-Process $appUrl
  exit 0
}

$profileDir = Join-Path $cacheDir 'app-profile'
if (-not (Test-Path $profileDir)) { New-Item -ItemType Directory -Path $profileDir -Force | Out-Null }

$browserArgs = @(
  "--app=$appUrl",
  "--user-data-dir=$profileDir",
  '--class=FullClips',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-features=Translate',
  '--window-size=1360,880'
)

$uiProc = Start-Process -FilePath $browser -ArgumentList $browserArgs -WorkingDirectory $root -PassThru

if ($startedHere -and $serverProc) {
  $uiProc.WaitForExit()
  # Si el navegador delegó la ventana a una instancia previa del mismo perfil, esperar mientras siga viva.
  $escaped = [Regex]::Escape($profileDir)
  while ($true) {
    $alive = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
      Where-Object { $_.CommandLine -match $escaped -and ($_.Name -match 'msedge|chrome') }
    if (-not $alive) { break }
    Start-Sleep -Milliseconds 600
  }
  if (-not $serverProc.HasExited) {
    try {
      & taskkill.exe /PID $serverProc.Id /T /F | Out-Null
    } catch {
      Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue
    }
  }
}
