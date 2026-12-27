param([ValidateSet('lzma', 'zlib')] [string]$Compression = 'zlib')
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$compiler = Join-Path $env:LOCALAPPDATA 'tauri\NSIS\makensis.exe'
$app = Join-Path $repoRoot 'target\release\foOm.exe'
$media = Join-Path $repoRoot 'apps\desktop\tauri-shell\src-tauri\binaries\ffmpeg-x86_64-pc-windows-msvc.exe'
$work = Join-Path $repoRoot ('target\installer-benchmark\' + $Compression)
New-Item -ItemType Directory -Force -Path $work | Out-Null
$benchExe = Join-Path $work 'extract-benchmark.exe'
$script = Join-Path $work 'benchmark.nsi'
$compressor = if ($Compression -eq 'lzma') { 'SetCompressor /SOLID lzma' } else { 'SetCompressor /FINAL zlib' }
@"
Unicode true
RequestExecutionLevel user
SilentInstall silent
$compressor
Name "foOm extraction benchmark"
OutFile "$benchExe"
Section
  SetOutPath "`$EXEDIR\extracted"
  File "$app"
  File /oname=ffmpeg.exe "$media"
SectionEnd
"@ | Set-Content -LiteralPath $script -Encoding UTF8
$build = [Diagnostics.Stopwatch]::StartNew()
& $compiler /V2 $script
if ($LASTEXITCODE -ne 0) { throw 'Benchmark compilation failed' }
$build.Stop()
$runs = @()
for ($run = 1; $run -le 3; $run++) {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $process = Start-Process -FilePath $benchExe -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
    $clock.Stop()
    if ($process.ExitCode -ne 0) { throw "Extraction failed: $($process.ExitCode)" }
    $runs += [Math]::Round($clock.Elapsed.TotalSeconds, 3)
}
# Integrity checks use streaming SHA-256, independent of PowerShell's optional hash cmdlet.
function Get-StreamingHash([string]$FilePath) {
    $stream = [IO.File]::OpenRead($FilePath)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
    finally { $sha.Dispose(); $stream.Dispose() }
}
foreach ($pair in @(@($app, 'foOm.exe'), @($media, 'ffmpeg.exe'))) {
    if ((Get-StreamingHash $pair[0]) -ne (Get-StreamingHash (Join-Path $work ('extracted\' + $pair[1])))) {
        throw "Extracted file differs: $($pair[1])"
    }
}
$result = [ordered]@{
    compression = $Compression
    payloadBytes = (Get-Item $app).Length + (Get-Item $media).Length
    installerBytes = (Get-Item $benchExe).Length
    buildSeconds = [Math]::Round($build.Elapsed.TotalSeconds, 3)
    extractionSeconds = $runs
    medianSeconds = ($runs | Sort-Object)[1]
    integrity = 'SHA256 MATCH: foOm.exe and ffmpeg.exe'
    scope = 'Same real payloads, extraction-only harness; no registry, shortcuts, or existing installation changes.'
}
$result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $work 'result.json') -Encoding UTF8
$result | ConvertTo-Json -Depth 5
