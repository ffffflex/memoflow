Add-Type -AssemblyName System.Drawing
$ink = [Drawing.Color]::FromArgb(19,43,53)
$mint = [Drawing.Color]::FromArgb(130,238,199)
$white = [Drawing.Color]::White
function Write-Mark($name, $background, $mark, $accent, $scale) {
  $bitmap = [Drawing.Bitmap]::new(1024,1024)
  $graphics = [Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = 'AntiAlias'
  $graphics.Clear($background)
  $graphics.TranslateTransform(512,512)
  $graphics.ScaleTransform($scale,$scale)
  $pen = [Drawing.Pen]::new($mark,32)
  $pen.StartCap = $pen.EndCap = 'Round'
  $pen.LineJoin = 'Round'
  $graphics.DrawLines($pen,[Drawing.Point[]]@(
    [Drawing.Point]::new(-188,142),[Drawing.Point]::new(-188,-142),
    [Drawing.Point]::new(-30,15),[Drawing.Point]::new(128,-142),
    [Drawing.Point]::new(128,-45)))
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
