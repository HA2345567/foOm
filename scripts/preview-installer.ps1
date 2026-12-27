param([switch]$Progress)
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$assets = Join-Path $repoRoot 'apps\desktop\tauri-shell\src-tauri\installer'
$work = Join-Path $repoRoot 'target\installer-preview'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$script = Join-Path $work 'preview.nsi'
$exe = Join-Path $work 'foom-setup-preview.exe'
$skip = if ($Progress) { 'Abort' } else { '' }
@"
Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor zlib
!include MUI2.nsh
!include "$assets\theme.nsh"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "$assets\header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "$assets\sidebar.bmp"
Name "foOom Setup - Visual Preview"
Caption "foOom Setup - Visual Preview"
BrandingText "Design preview / Test folder only"
SetFont "Segoe UI" 10
ShowInstDetails show
OutFile "$exe"
InstallDir "$work\extracted"
!define MUI_PAGE_CUSTOMFUNCTION_PRE PreviewSkip
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FoomPageShow
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_PRE PreviewSkip
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FoomPageShow
!insertmacro MUI_PAGE_DIRECTORY
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FoomProgressShow
!insertmacro MUI_PAGE_INSTFILES
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FoomPageShow
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "English"
Function PreviewSkip
  $skip
FunctionEnd
Section
  SetOutPath "`$INSTDIR"
  !insertmacro MUI_HEADER_TEXT "Installing the recorder and editor" "Step 1 of 3 / Copying foOom to your device"
  DetailPrint "Visual preview: no app installation or registry changes."
  DetailPrint "Install location: `$INSTDIR"
  File "${repoRoot}\LICENSE"
  ; Inspection pause belongs ONLY to this tiny design preview, never production
  ; or the real-payload speed benchmark.
  Sleep 45000
SectionEnd
"@ | Set-Content -LiteralPath $script -Encoding UTF8
& (Join-Path $env:LOCALAPPDATA 'tauri\NSIS\makensis.exe') /V3 $script
if ($LASTEXITCODE -ne 0) { throw 'Preview compilation failed' }
Write-Host $exe
