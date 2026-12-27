; foOom's native setup presentation. No installation or registry behavior here.
!define MUI_BGCOLOR "0F0F0F"
!define MUI_TEXTCOLOR "F7F7F7"
!define MUI_INSTFILESPAGE_COLORS "DBDBDB 161616"
!define MUI_INSTFILESPAGE_PROGRESSBAR "colored"
!define MUI_DIRECTORYPAGE_BGCOLOR "282828"
!define MUI_WELCOMEPAGE_TITLE "Install foOom"
!define MUI_WELCOMEPAGE_TEXT "Screen recorder and video editor for Windows.$\r$\n$\r$\nSetup includes the recording toolbar, editor and local video export tools.$\r$\n$\r$\nChoose Next to review your install location."
!define MUI_FINISHPAGE_TITLE "You're all set"
!define MUI_FINISHPAGE_TEXT "foOom is installed and ready to open.$\r$\n$\r$\nStart with the recording toolbar. Use Open editor to import a video or reopen a project."
!define MUI_CUSTOMFUNCTION_GUIINIT FoomWindowInit

Var FoomBodyFont
Var FoomTitleFont
Var FoomCoverFont
Var FoomLogFont

Function FoomWindowInit
  Push $0
  CreateFont $FoomBodyFont "Segoe UI" 10
  CreateFont $FoomTitleFont "Segoe UI" 12 600
  CreateFont $FoomCoverFont "Segoe UI" 18 600
  CreateFont $FoomLogFont "Consolas" 9
  SetCtlColors $HWNDPARENT F7F7F7 0F0F0F
  ; Keep the title bar consistent on Windows versions that support dark captions.
  ; Older Windows versions simply ignore this optional DWM attribute.
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
  GetDlgItem $0 $HWNDPARENT 1034
  SetCtlColors $0 9E9E9E 0F0F0F
  SendMessage $0 ${WM_SETFONT} $FoomBodyFont 1
  GetDlgItem $0 $HWNDPARENT 1037
  SendMessage $0 ${WM_SETFONT} $FoomTitleFont 1
  GetDlgItem $0 $HWNDPARENT 1038
  SendMessage $0 ${WM_SETFONT} $FoomBodyFont 1
  Pop $0
FunctionEnd

Function .onGUIEnd
  System::Call 'gdi32::DeleteObject(p $FoomBodyFont)'
  System::Call 'gdi32::DeleteObject(p $FoomTitleFont)'
  System::Call 'gdi32::DeleteObject(p $FoomCoverFont)'
  System::Call 'gdi32::DeleteObject(p $FoomLogFont)'
FunctionEnd

Function FoomPageShow
  Push $0
  Push $1
  Push $2
  Push $3
  FindWindow $0 "#32770" "" $HWNDPARENT
  SetCtlColors $0 F7F7F7 161616
  System::Call 'user32::GetWindow(p r0, i 5) p.r1'
  foom_control_loop:
    StrCmp $1 0 foom_controls_done
    System::Call 'user32::GetClassNameW(p r1, w .r2, i ${NSIS_MAX_STRLEN})'
    StrCmp $2 "Static" foom_static
    StrCmp $2 "Edit" foom_edit
    StrCmp $2 "Button" foom_button foom_next_control
    foom_button:
      System::Call 'user32::GetWindowLongW(p r1, i -16) i.r3'
      IntOp $3 $3 & 0xF
      ; Keep system push buttons and their keyboard/focus behavior intact.
      IntCmp $3 2 foom_static foom_next_control foom_static
    foom_edit:
      SetCtlColors $1 F0F0F0 282828
      Goto foom_next_control
    foom_static:
      SetCtlColors $1 DBDBDB 161616
      SendMessage $1 ${WM_SETFONT} $FoomBodyFont 1
    foom_next_control:
      System::Call 'user32::GetWindow(p r1, i 2) p.r1'
      Goto foom_control_loop
  foom_controls_done:
  GetDlgItem $1 $0 1201
  SendMessage $1 ${WM_SETFONT} $FoomCoverFont 1
  Pop $3
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

Function FoomProgressShow
  Call FoomPageShow
  Push $0
  Push $1
  FindWindow $0 "#32770" "" $HWNDPARENT
  GetDlgItem $1 $0 1004
  ; Theme-free progress bars honor the neutral palette instead of system green.
  System::Call 'uxtheme::SetWindowTheme(p r1, w "", w "")'
  SendMessage $1 0x0409 0 0x00F0F0F0
  SendMessage $1 0x2001 0 0x00282828
  GetDlgItem $1 $0 1016
  SendMessage $1 ${WM_SETFONT} $FoomLogFont 1
  ; Remove the recessed Windows border around the log; keep its scrolling,
  ; selection, and native accessibility behavior.
  System::Call 'user32::GetWindowLongW(p r1, i -20) i.r0'
  IntOp $0 $0 & 0xFFFDFDFF
  System::Call 'user32::SetWindowLongW(p r1, i -20, i r0)'
  System::Call 'user32::SetWindowPos(p r1, p 0, i 0, i 0, i 0, i 0, i 0x27)'
  Pop $1
  Pop $0
FunctionEnd
