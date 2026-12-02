$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$repository = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$artwork = Join-Path $repository 'apps/android/branding/approved-cs-v3.png'
$source = [Drawing.Image]::FromFile($artwork)
function Write-Icon([string]$path, [int]$size, [bool]$adaptive) {
    $bitmap = [Drawing.Bitmap]::new($size, $size)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    try {
        $graphics.Clear([Drawing.Color]::FromArgb(255, 6, 59, 48))
        $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        # The approved monogram is inset into Android's 108dp adaptive canvas.
        $artSize = if ($adaptive) { [int]($size * 0.54) } else { [int]($size * 0.84) }
        $offset = [int](($size - $artSize) / 2)
        $graphics.DrawImage($source, $offset, $offset, $artSize, $artSize)
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($path)) | Out-Null
        $bitmap.Save($path, [Drawing.Imaging.ImageFormat]::Png)
    } finally { $graphics.Dispose(); $bitmap.Dispose() }
}
try {
    $res = Join-Path $repository 'apps/android/android/app/src/main/res'
    foreach ($density in @(@('mdpi',48,108),@('hdpi',72,162),@('xhdpi',96,216),@('xxhdpi',144,324),@('xxxhdpi',192,432))) {
        Write-Icon (Join-Path $res "mipmap-$($density[0])/ic_launcher.png") $density[1] $false
        Write-Icon (Join-Path $res "mipmap-$($density[0])/ic_launcher_round.png") $density[1] $false
        Write-Icon (Join-Path $res "mipmap-$($density[0])/ic_launcher_foreground.png") $density[2] $true
    }
    Write-Icon (Join-Path $repository 'apps/android/public/icon.png') 192 $false
} finally { $source.Dispose() }
