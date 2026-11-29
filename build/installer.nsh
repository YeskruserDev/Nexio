; Nexio installer — dark theme + branding (included by electron-builder)

!macro nxRedefine NAME VALUE
  !ifdef ${NAME}
    !undef ${NAME}
  !endif
  !define ${NAME} "${VALUE}"
!macroend

!macro customHeader
  BrandingText " "
!macroend

; colours + texts must be (re)defined right before each page is added
!macro nxDarkColors
  !insertmacro nxRedefine MUI_BGCOLOR "0B0B0C"
  !insertmacro nxRedefine MUI_TEXTCOLOR "F2F2F5"
!macroend

!ifndef BUILD_UNINSTALLER
; ---- dark window chrome: dark title bar + dark buttons (Windows 10/11)
!macro nxDarkButton ID
  GetDlgItem $1 $HWNDPARENT ${ID}
  System::Call 'uxtheme::SetWindowTheme(p r1, w "DarkMode_Explorer", p 0)'
!macroend
Function nxGuiInit
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 19, *i 1, i 4)'
  SetCtlColors $HWNDPARENT F2F2F5 0B0B0C
  !insertmacro nxDarkButton 1
  !insertmacro nxDarkButton 2
  !insertmacro nxDarkButton 3
  ; header strip (page title / subtitle)
  GetDlgItem $1 $HWNDPARENT 1034
  SetCtlColors $1 F2F2F5 141418
  GetDlgItem $1 $HWNDPARENT 1037
  SetCtlColors $1 F2F2F5 141418
  GetDlgItem $1 $HWNDPARENT 1038
  SetCtlColors $1 A8A8B2 141418
  ; hide the light etched separator lines and the branding text
  GetDlgItem $1 $HWNDPARENT 1035
  ShowWindow $1 0
  GetDlgItem $1 $HWNDPARENT 1036
  ShowWindow $1 0
  GetDlgItem $1 $HWNDPARENT 1028
  ShowWindow $1 0
  GetDlgItem $1 $HWNDPARENT 1256
  ShowWindow $1 0
FunctionEnd

; ---- progress page: dark background, neon progress bar
Function nxWelcomeShow
  Call nxGuiInit
FunctionEnd

Function nxDarkInstFiles
  Call nxGuiInit
  FindWindow $0 "#32770" "" $HWNDPARENT
  SetCtlColors $0 F2F2F5 0B0B0C
  GetDlgItem $1 $0 1006
  SetCtlColors $1 F2F2F5 0B0B0C
  GetDlgItem $1 $0 1004
  System::Call 'uxtheme::SetWindowTheme(p r1, w " ", w " ")'
  SendMessage $1 0x0409 0 0x00882EFF
  SendMessage $1 0x2001 0 0x00221A1A
  GetDlgItem $1 $0 1016
  SendMessage $1 0x1001 0 0x000C0B0B
  SendMessage $1 0x1026 0 0x000C0B0B
  SendMessage $1 0x1024 0 0x00C8C8CC
  System::Call 'uxtheme::SetWindowTheme(p r1, w "DarkMode_Explorer", p 0)'
  GetDlgItem $1 $0 1027
  ShowWindow $1 0
  ; header (title / subtitle)
  GetDlgItem $1 $HWNDPARENT 1034
  SetCtlColors $1 F2F2F5 0B0B0C
  GetDlgItem $1 $HWNDPARENT 1037
  SetCtlColors $1 F2F2F5 0B0B0C
  GetDlgItem $1 $HWNDPARENT 1038
  SetCtlColors $1 A8A8B2 0B0B0C
FunctionEnd

; ---- finish page: make the "Launch Nexio" checkbox readable on black
Function nxDarkFinish
  Call nxGuiInit
  FindWindow $0 "#32770" "" $HWNDPARENT
  GetDlgItem $1 $0 1203
  System::Call 'uxtheme::SetWindowTheme(p r1, w " ", w " ")'
  SetCtlColors $1 F2F2F5 0B0B0C
FunctionEnd

!endif

!macro customWelcomePage
  !insertmacro nxDarkColors
  !define MUI_WELCOMEPAGE_TITLE "Welcome to Nexio"
  !define MUI_WELCOMEPAGE_TITLE_3LINES
  !define MUI_WELCOMEPAGE_TEXT "Nexio is a fast, private and endlessly customizable web browser.$\r$\n$\r$\n  •  Built-in ad blocker and YouTube ad skipper$\r$\n  •  Free VPN through the Tor network$\r$\n  •  Encrypted password manager$\r$\n  •  Split view, live wallpapers and Theme Studio$\r$\n$\r$\nMade by emilio p.$\r$\n$\r$\nClick Next to install."
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW nxWelcomeShow
  !insertmacro MUI_PAGE_WELCOME
  ; the next page electron-builder adds is the progress page
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW nxDarkInstFiles
!macroend

!macro customFinishPage
  Function StartApp
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd
  !insertmacro nxDarkColors
  !define MUI_FINISHPAGE_TITLE "Nexio is ready to go"
  !define MUI_FINISHPAGE_TITLE_3LINES
  !define MUI_FINISHPAGE_TEXT "Nexio has been installed on your PC.$\r$\n$\r$\nWhen it opens, a quick setup will help you pick a theme, bring over your bookmarks and make Nexio your default browser."
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_TEXT "Launch Nexio now"
  !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW nxDarkFinish
  !insertmacro MUI_PAGE_FINISH
!macroend

; register Nexio as a browser so it shows up in Windows "Default apps"
!macro customInstall
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio" "" "Nexio"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\DefaultIcon" "" "$INSTDIR\Nexio.exe,0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\shell\open\command" "" '"$INSTDIR\Nexio.exe"'
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\Capabilities" "ApplicationName" "Nexio"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\Capabilities" "ApplicationIcon" "$INSTDIR\Nexio.exe,0"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\Capabilities" "ApplicationDescription" "Nexio — a fast, private, customizable web browser"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\Capabilities\StartMenu" "StartMenuInternet" "Nexio"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\Capabilities\URLAssociations" "http" "NexioURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\Capabilities\URLAssociations" "https" "NexioURL"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\Capabilities\FileAssociations" ".htm" "NexioHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\Capabilities\FileAssociations" ".html" "NexioHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\Capabilities\FileAssociations" ".pdf" "NexioHTML"
  WriteRegStr HKCU "Software\Clients\StartMenuInternet\Nexio\Capabilities\FileAssociations" ".svg" "NexioHTML"
  WriteRegStr HKCU "Software\RegisteredApplications" "Nexio" "Software\Clients\StartMenuInternet\Nexio\Capabilities"
  WriteRegStr HKCU "Software\Classes\NexioURL" "" "Nexio URL"
  WriteRegStr HKCU "Software\Classes\NexioURL" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\NexioURL\DefaultIcon" "" "$INSTDIR\Nexio.exe,0"
  WriteRegStr HKCU "Software\Classes\NexioURL\shell\open\command" "" '"$INSTDIR\Nexio.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\NexioHTML" "" "Nexio Document"
  WriteRegStr HKCU "Software\Classes\NexioHTML\DefaultIcon" "" "$INSTDIR\Nexio.exe,0"
  WriteRegStr HKCU "Software\Classes\NexioHTML\shell\open\command" "" '"$INSTDIR\Nexio.exe" "%1"'
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Clients\StartMenuInternet\Nexio"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Nexio"
  DeleteRegKey HKCU "Software\Classes\NexioURL"
  DeleteRegKey HKCU "Software\Classes\NexioHTML"
!macroend
