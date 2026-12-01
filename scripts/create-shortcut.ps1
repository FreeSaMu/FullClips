param(
  [switch]$NoStartMenu
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$iconScript = Join-Path $PSScriptRoot 'make-icon.ps1'
$iconPath = Join-Path $root 'assets\fullclips.ico'
$vbsPath = Join-Path $root 'Abrir FullClips.vbs'
$wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'

if (-not (Test-Path $iconPath)) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $iconScript -OutPath $iconPath
}

$shell = New-Object -ComObject WScript.Shell
$targets = @([Environment]::GetFolderPath('Desktop'))
if (-not $NoStartMenu) {
  $targets += [Environment]::GetFolderPath('Programs')
}

foreach ($dir in $targets) {
  if (-not $dir -or -not (Test-Path $dir)) { continue }
  $oldLnk = Join-Path $dir 'OpenClip Español.lnk'
  if (Test-Path $oldLnk) { Remove-Item $oldLnk -Force -ErrorAction SilentlyContinue }
  $lnkPath = Join-Path $dir 'FullClips.lnk'
  $sc = $shell.CreateShortcut($lnkPath)
  $sc.TargetPath = $wscript
  $sc.Arguments = "`"$vbsPath`""
  $sc.WorkingDirectory = $root
  $sc.IconLocation = "$iconPath,0"
  $sc.Description = 'FullClips — Estudio local de clips y subtítulos en español (por FreeSaMu)'
  $sc.Save()
  Write-Host "Acceso directo creado: $lnkPath"
}
