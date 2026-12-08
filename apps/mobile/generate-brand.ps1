Add-Type -AssemblyName System.Drawing
$ink = [Drawing.Color]::FromArgb(19,43,53)
$mint = [Drawing.Color]::FromArgb(130,238,199)
$white = [Drawing.Color]::White
function Write-Mark($name, $background, $mark, $accent, $scale, $size = 1024) {
  $bitmap = [Drawing.Bitmap]::new($size,$size)
  $graphics = [Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = 'AntiAlias'
  $graphics.Clear($background)
  $graphics.TranslateTransform($size/2,$size/2)
  $graphics.ScaleTransform($scale*$size/1024,$scale*$size/1024)
  $pen = [Drawing.Pen]::new($mark,32)
  $pen.StartCap = $pen.EndCap = 'Round'
  $pen.LineJoin = 'Round'
  $graphics.DrawLines($pen,[Drawing.Point[]]@(
    [Drawing.Point]::new(-188,142),[Drawing.Point]::new(-188,-142),
    [Drawing.Point]::new(100,-142)))
  $graphics.DrawLine($pen,-188,0,24,0)
  $pen.Color = $accent
  $graphics.DrawLines($pen,[Drawing.Point[]]@(
    [Drawing.Point]::new(27,79),[Drawing.Point]::new(84,136),[Drawing.Point]::new(202,18)))
  $pen.Dispose()
  $graphics.Dispose()
  $bitmap.Save((Join-Path $PSScriptRoot "assets/$name"),[Drawing.Imaging.ImageFormat]::Png)
  $bitmap.Dispose()
}
Write-Mark 'icon.png' $ink $white $mint 1.5
Write-Mark 'android-icon-foreground.png' ([Drawing.Color]::Transparent) $white $mint 1.15
Write-Mark 'android-icon-monochrome.png' ([Drawing.Color]::Transparent) $white $white 1.15
Write-Mark 'splash-icon.png' ([Drawing.Color]::Transparent) $white $mint 2
Write-Mark '../../../public/icon-192.png' $ink $white $mint 1.5 192
Write-Mark '../../../public/icon-512.png' $ink $white $mint 1.5 512
Write-Mark '../../../public/icon-512-maskable.png' $ink $white $mint 1.4 512
Write-Mark '../../../public/apple-touch-icon.png' $ink $white $mint 1.5 180
$png = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot '../../public/icon-192.png'))
$icon = [IO.MemoryStream]::new()
$writer = [IO.BinaryWriter]::new($icon)
try {
  $writer.Write([byte[]]@(0,0,1,0,1,0,192,192,0,0,1,0,32,0))
  $writer.Write([int]$png.Length)
  $writer.Write([int]22)
  $writer.Write($png)
  [IO.File]::WriteAllBytes((Join-Path $PSScriptRoot '../../app/favicon.ico'), $icon.ToArray())
} finally {
  $writer.Dispose()
}
