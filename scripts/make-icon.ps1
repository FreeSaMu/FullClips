param(
  [string]$OutPath = (Join-Path $PSScriptRoot '..\assets\fullclips.ico')
)

Add-Type -AssemblyName System.Drawing

function New-RoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2.0
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function Draw-FullClipsBitmap([int]$size) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.Clear([System.Drawing.Color]::Transparent)

  $s = $size / 64.0

  $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 59, 59))
  $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 17, 17, 17), [float](4.0 * $s))
  $goldColor = [System.Drawing.Color]::FromArgb(255, 255, 227, 108)
  $goldBrush = New-Object System.Drawing.SolidBrush($goldColor)
  $goldPen = New-Object System.Drawing.Pen($goldColor, [float](4.2 * $s))
  $goldPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  $tickPen = New-Object System.Drawing.Pen($goldColor, [float](3.6 * $s))
  $tickPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $tickPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

  $pad = 3.0 * $s
  $diam = 58.0 * $s
  $g.FillEllipse($bgBrush, $pad, $pad, $diam, $diam)
  $g.DrawEllipse($borderPen, $pad, $pad, $diam, $diam)

  $rectPath = New-RoundedRectPath ([float](17 * $s)) ([float](19 * $s)) ([float](30 * $s)) ([float](26 * $s)) ([float](6 * $s))
  $g.DrawPath($goldPen, $rectPath)
  $rectPath.Dispose()

  foreach ($tx in @(23, 32, 41)) {
    $g.DrawLine($tickPen, [float]($tx * $s), [float](19 * $s), [float]($tx * $s), [float](15.5 * $s))
  }

  $playPts = [System.Drawing.PointF[]]@(
    (New-Object System.Drawing.PointF([float](27.5 * $s), [float](25.5 * $s))),
    (New-Object System.Drawing.PointF([float](40.5 * $s), [float](32.0 * $s))),
    (New-Object System.Drawing.PointF([float](27.5 * $s), [float](38.5 * $s)))
  )
  $g.FillPolygon($goldBrush, $playPts)

  $tickPen.Dispose()
  $goldPen.Dispose()
  $goldBrush.Dispose()
  $borderPen.Dispose()
  $bgBrush.Dispose()
  $g.Dispose()
  return $bmp
}

$sizes = @(16, 24, 32, 48, 64, 256)
$pngImages = @()
foreach ($sz in $sizes) {
  $bmp = Draw-FullClipsBitmap $sz
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $pngImages += ,@($sz, $ms.ToArray())
  $ms.Dispose()
  $bmp.Dispose()
}

$outDir = Split-Path -Parent $OutPath
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }

$fs = [System.IO.File]::Open($OutPath, [System.IO.FileMode]::Create)
$bw = New-Object System.IO.BinaryWriter($fs)

$bw.Write([uint16]0)
$bw.Write([uint16]1)
$bw.Write([uint16]$pngImages.Count)

$offset = 6 + (16 * $pngImages.Count)
foreach ($entry in $pngImages) {
  $sz = $entry[0]
  $bytes = $entry[1]
  $dim = if ($sz -ge 256) { [byte]0 } else { [byte]$sz }
  $bw.Write($dim)
  $bw.Write($dim)
  $bw.Write([byte]0)
  $bw.Write([byte]0)
  $bw.Write([uint16]1)
  $bw.Write([uint16]32)
  $bw.Write([uint32]$bytes.Length)
  $bw.Write([uint32]$offset)
  $offset += $bytes.Length
}

foreach ($entry in $pngImages) {
  $bw.Write([byte[]]$entry[1])
}

$bw.Dispose()
$fs.Dispose()
Write-Host "Icono generado: $OutPath"
