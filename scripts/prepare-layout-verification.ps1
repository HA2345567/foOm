param(
  [Parameter(Mandatory=$true)][string]$RecordingPath,
  [string]$WebcamPath,
  [double]$StartSeconds = 0
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$publicDir = Join-Path $repo 'apps/desktop/ui-react/public'
if (-not $WebcamPath) {
  $metadata = Get-Content -LiteralPath ([IO.Path]::ChangeExtension($RecordingPath, '.json')) -Raw | ConvertFrom-Json
  $WebcamPath = $metadata.cameraVideoPath
}
if (-not (Test-Path -LiteralPath $RecordingPath -PathType Leaf)) { throw 'Screen recording was not found.' }
if (-not $WebcamPath -or -not (Test-Path -LiteralPath $WebcamPath -PathType Leaf)) { throw 'A webcam recording is required.' }
$ffmpeg = (Get-Command ffmpeg -CommandType Application).Source
$assets = @(
  @{ Source = $RecordingPath; Name = '__autozoom-layout-screen.mp4' },
  @{ Source = $WebcamPath; Name = '__autozoom-layout-webcam.mp4' }
)
foreach ($asset in $assets) {
  & $ffmpeg -v error -threads 1 -ss $StartSeconds -i $asset.Source -t 3 -vf 'scale=640:-2' -an -c:v libx264 -preset ultrafast -crf 18 -y (Join-Path $publicDir $asset.Name)
  if ($LASTEXITCODE -ne 0) { throw "Could not prepare $($asset.Name)." }
}
Write-Host 'Prepared three-second screen and webcam fixtures. They are excluded from release bundles.'
