param(
  [Parameter(Mandatory=$true)][string]$RecordingPath,
  [double]$StartSeconds = 38
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$publicDir = Join-Path $repo 'apps/desktop/ui-react/public'
$metadata = Get-Content -LiteralPath ([IO.Path]::ChangeExtension($RecordingPath, '.json')) -Raw | ConvertFrom-Json
$startMs = $StartSeconds * 1000
$clicks = @($metadata.events | Where-Object { $_.type -eq 'click_down' -and $_.t -ge $startMs -and $_.t -lt ($startMs + 8000) } | ForEach-Object {
  [pscustomobject]@{ timeMs = $_.t - $startMs; cx = ($_.x - $metadata.captureX) / $metadata.width; cy = ($_.y - $metadata.captureY) / $metadata.height; interactionType = if ($_.btn -eq 'right') { 'right-click' } elseif ($_.btn -eq 'middle') { 'middle-click' } else { 'click' } }
})
if ($clicks.Count -eq 0) { throw 'Choose an eight-second range containing recorded clicks.' }
& ffmpeg -hide_banner -loglevel error -y -ss $StartSeconds -i $RecordingPath -t 8 -vf scale=640:360 -an -c:v libx264 -preset ultrafast -crf 18 (Join-Path $publicDir '__autozoom-real.mp4')
if ($LASTEXITCODE -ne 0) { throw 'Could not prepare the real recording fixture.' }
@{ clicks = $clicks; startSeconds = $StartSeconds; durationSeconds = 8 } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $publicDir '__autozoom-real.json') -Encoding UTF8
& ffmpeg -hide_banner -loglevel error -y -f lavfi -i 'testsrc2=size=640x360:rate=30' -t 8 -vf 'drawbox=x=170:y=120:w=40:h=40:color=red:t=fill,drawbox=x=430:y=160:w=40:h=40:color=blue:t=fill,drawbox=x=300:y=336:w=40:h=20:color=lime:t=fill' -c:v libx264 -preset ultrafast -crf 12 (Join-Path $publicDir '__autozoom-fixture.mp4')
if ($LASTEXITCODE -ne 0) { throw 'Could not prepare the deterministic edge fixture.' }
Write-Host "Prepared real recording with $($clicks.Count) recorded clicks and an edge-case fixture. These files are excluded from release bundles."
