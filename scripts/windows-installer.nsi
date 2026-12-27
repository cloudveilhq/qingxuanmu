Unicode true
RequestExecutionLevel user
SetCompressor /SOLID zlib

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"

!ifndef APP_KEY
  !define APP_KEY "QingXuanMu"
!endif
!ifndef MENU_LINK
  !define MENU_LINK "$SMPROGRAMS\轻悬幕.lnk"
!endif
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_KEY}"
!define RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define APPROVED_KEY "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"

Name "轻悬幕 ${APP_VERSION}"
OutFile "${SETUP_EXE}"
InstallDir "$LOCALAPPDATA\Programs\QingXuanMu"
InstallDirRegKey HKCU "${UNINSTALL_KEY}" "InstallLocation"
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey /LANG=2052 "ProductName" "轻悬幕"
VIAddVersionKey /LANG=2052 "FileDescription" "轻悬幕 Windows 安装程序"
VIAddVersionKey /LANG=2052 "FileVersion" "${APP_VERSION}"
VIAddVersionKey /LANG=2052 "LegalCopyright" "轻悬幕开发者"

!define MUI_ICON "..\assets\branding\app.ico"
!define MUI_UNICON "..\assets\branding\app.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\QingXuanMu.exe"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

!macro RequireClosed
  ${If} ${FileExists} "$INSTDIR\QingXuanMu.exe"
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\QingXuanMu.exe", i 0x40000000, i 0, p 0, i 3, i 0x80, p 0) p.r0'
    ${If} $0 == -1
      IfSilent +2
      MessageBox MB_OK|MB_ICONEXCLAMATION "请先从托盘退出轻悬幕，并确认安装目录可以写入，然后重试。"
      SetErrorLevel 1
      Abort
    ${EndIf}
    System::Call 'kernel32::CloseHandle(p r0)'
  ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
    IfSilent +2
    MessageBox MB_OK|MB_ICONSTOP "此安装包适用于 64 位 Windows。"
    SetErrorLevel 1
    Abort
  ${EndIf}
FunctionEnd

Section "轻悬幕"
  !insertmacro RequireClosed
  SetOutPath "$INSTDIR"
  ClearErrors
  File /r "${APP_DIR}\*"
  File /oname=NSIS-COPYING.txt "${NSIS_LICENSE}"
  IfErrors failed
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "${MENU_LINK}" "$INSTDIR\QingXuanMu.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "轻悬幕"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\QingXuanMu.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  IfErrors failed done
  failed:
    IfSilent +2
    MessageBox MB_OK|MB_ICONSTOP "安装未完成。请确认安装目录可写，然后重试。"
    SetErrorLevel 1
    Abort
  done:
SectionEnd

Section "Uninstall"
  !insertmacro RequireClosed
  ReadRegStr $0 HKCU "${RUN_KEY}" "${APP_KEY}"
  ${If} $0 == '"$INSTDIR\QingXuanMu.exe" --autostart'
    DeleteRegValue HKCU "${RUN_KEY}" "${APP_KEY}"
    DeleteRegValue HKCU "${APPROVED_KEY}" "${APP_KEY}"
  ${EndIf}
  Delete "${MENU_LINK}"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  !include "${UNINSTALL_FILES}"
  Delete "$INSTDIR\NSIS-COPYING.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
