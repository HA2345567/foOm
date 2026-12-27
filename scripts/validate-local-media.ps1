param(
    [string]$Ffmpeg = 'ffmpeg',
    [string]$Ffprobe = 'ffprobe',
    [string]$OutputDirectory = (Join-Path $PSScriptRoot '../target/hardware-validation')
)
$ErrorActionPreference = 'Stop'
$null = New-Item -ItemType Directory -Path $OutputDirectory -Force
$OutputDirectory = (Resolve-Path -LiteralPath $OutputDirectory).Path
$results = @()
foreach ($encoder in @('libx264', 'h264_qsv', 'h264_nvenc', 'h264_amf')) {
    $output = Join-Path $OutputDirectory "$encoder.mp4"
    $log = Join-Path $OutputDirectory "$encoder.log"
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $ErrorActionPreference = 'Continue'
    & $Ffmpeg -hide_banner -loglevel error -y -f lavfi -i 'testsrc2=size=640x360:rate=30' -f lavfi -i 'sine=frequency=440:sample_rate=48000' -t 2 -c:v $encoder -pix_fmt yuv420p -c:a aac -movflags +faststart $output 2> $log
    $encoded = $LASTEXITCODE -eq 0
    $ErrorActionPreference = 'Stop'
    $decoded = $false
    $probe = $null
    if ($encoded) {
        $ErrorActionPreference = 'Continue'
        & $Ffmpeg -hide_banner -loglevel error -i $output -f null - 2>> $log
        $decoded = $LASTEXITCODE -eq 0
        $ErrorActionPreference = 'Stop'
        $rawProbe = & $Ffprobe -v error -show_entries 'format=duration:stream=codec_name,width,height,codec_type' -of json $output
        if ($LASTEXITCODE -eq 0) { $probe = ($rawProbe -join "`n") | ConvertFrom-Json }
    }
    $video = @($probe.streams | Where-Object codec_type -eq 'video')
    $audio = @($probe.streams | Where-Object codec_type -eq 'audio')
    $valid = $encoded -and $decoded -and $video.Count -eq 1 -and $audio.Count -eq 1 -and $video[0].width -eq 640 -and $video[0].height -eq 360 -and [Math]::Abs([double]$probe.format.duration - 2) -lt 0.15
    $watch.Stop()
    $results += [pscustomobject]@{ encoder = $encoder; passed = $valid; seconds = $watch.Elapsed.TotalSeconds; output = $output; log = $log; media = $probe }
}
$report = [pscustomobject]@{ createdAt = [DateTimeOffset]::Now.ToString('o'); os = [Environment]::OSVersion.VersionString; architecture = $env:PROCESSOR_ARCHITECTURE; checks = $results; scope = 'Synthetic FFmpeg encoder/decode checks only. Does not certify WebCodecs, screen capture, devices, or clean installation.' }
$report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $OutputDirectory 'results.json') -Encoding UTF8
$results | Select-Object encoder,passed,seconds | Format-Table
if (-not ($results | Where-Object encoder -eq 'libx264').passed) { throw 'Baseline software MP4 encode/decode validation failed. See results.json and encoder log.' }
