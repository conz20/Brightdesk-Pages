!macro customInstallMode
  ; Keep Pages per-user: no machine-wide registry writes or administrator install.
  StrCpy $isForceCurrentInstall "1"
!macroend

!macro customInstall
  ; Offer Pages in Open With for this Windows user only.
  ; Never set extension defaults or modify Windows UserChoice hashes.
  WriteRegStr HKCU "Software\Classes\.docx\OpenWithProgids" "Brightdesk.Pages.Document" ""
  WriteRegStr HKCU "Software\Classes\.txt\OpenWithProgids" "Brightdesk.Pages.Text" ""
  WriteRegStr HKCU "Software\Classes\.md\OpenWithProgids" "Brightdesk.Pages.Markdown" ""
  WriteRegStr HKCU "Software\Classes\.html\OpenWithProgids" "Brightdesk.Pages.HTML" ""
  WriteRegStr HKCU "Software\Classes\.bdesk\OpenWithProgids" "Brightdesk.Pages.Project" ""

  WriteRegStr HKCU "Software\Classes\Brightdesk.Pages.Document" "" "Brightdesk Pages Word document"
  WriteRegStr HKCU "Software\Classes\Brightdesk.Pages.Document\shell\open\command" "" "$\"$INSTDIR\Brightdesk Pages.exe$\" $\"%1$\""
  WriteRegStr HKCU "Software\Classes\Brightdesk.Pages.Text" "" "Brightdesk Pages text document"
  WriteRegStr HKCU "Software\Classes\Brightdesk.Pages.Text\shell\open\command" "" "$\"$INSTDIR\Brightdesk Pages.exe$\" $\"%1$\""
  WriteRegStr HKCU "Software\Classes\Brightdesk.Pages.Markdown" "" "Brightdesk Pages Markdown document"
  WriteRegStr HKCU "Software\Classes\Brightdesk.Pages.Markdown\shell\open\command" "" "$\"$INSTDIR\Brightdesk Pages.exe$\" $\"%1$\""
  WriteRegStr HKCU "Software\Classes\Brightdesk.Pages.HTML" "" "Brightdesk Pages HTML document"
  WriteRegStr HKCU "Software\Classes\Brightdesk.Pages.HTML\shell\open\command" "" "$\"$INSTDIR\Brightdesk Pages.exe$\" $\"%1$\""
  WriteRegStr HKCU "Software\Classes\Brightdesk.Pages.Project" "" "Brightdesk Pages project"
  WriteRegStr HKCU "Software\Classes\Brightdesk.Pages.Project\shell\open\command" "" "$\"$INSTDIR\Brightdesk Pages.exe$\" $\"%1$\""

  WriteRegStr HKCU "Software\Classes\Applications\Brightdesk Pages.exe" "FriendlyAppName" "Brightdesk Pages"
  WriteRegStr HKCU "Software\Classes\Applications\Brightdesk Pages.exe\SupportedTypes" ".docx" ""
  WriteRegStr HKCU "Software\Classes\Applications\Brightdesk Pages.exe\SupportedTypes" ".txt" ""
  WriteRegStr HKCU "Software\Classes\Applications\Brightdesk Pages.exe\SupportedTypes" ".md" ""
  WriteRegStr HKCU "Software\Classes\Applications\Brightdesk Pages.exe\SupportedTypes" ".html" ""
  WriteRegStr HKCU "Software\Classes\Applications\Brightdesk Pages.exe\SupportedTypes" ".bdesk" ""
  WriteRegStr HKCU "Software\Classes\Applications\Brightdesk Pages.exe\shell\open\command" "" "$\"$INSTDIR\Brightdesk Pages.exe\" $\"%1$\""
!macroend

!macro customUnInit
  ; Do not block automatic updates; the new installer refreshes the same HKCU entries.
  ${ifNot} ${isUpdated}
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.docx\UserChoice" "ProgId"
    StrCmp $R0 "Brightdesk.Pages.Document" pages_default_in_use
    StrCmp $R0 "Applications\Brightdesk Pages.exe" pages_default_in_use
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.txt\UserChoice" "ProgId"
    StrCmp $R0 "Brightdesk.Pages.Text" pages_default_in_use
    StrCmp $R0 "Applications\Brightdesk Pages.exe" pages_default_in_use
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.md\UserChoice" "ProgId"
    StrCmp $R0 "Brightdesk.Pages.Markdown" pages_default_in_use
    StrCmp $R0 "Applications\Brightdesk Pages.exe" pages_default_in_use
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.html\UserChoice" "ProgId"
    StrCmp $R0 "Brightdesk.Pages.HTML" pages_default_in_use
    StrCmp $R0 "Applications\Brightdesk Pages.exe" pages_default_in_use
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\FileExts\.bdesk\UserChoice" "ProgId"
    StrCmp $R0 "Brightdesk.Pages.Project" pages_default_in_use
    StrCmp $R0 "Applications\Brightdesk Pages.exe" pages_default_in_use
    Goto pages_default_check_complete

  pages_default_in_use:
    MessageBox MB_ICONEXCLAMATION|MB_OK "Brightdesk Pages is still selected as the default app for one or more file types. Windows requires you to choose another default before Pages can be removed. Windows Settings will open so you can change those defaults. Run the uninstaller again after changing them."
    ExecShell "open" "ms-settings:defaultapps"
    Abort

  pages_default_check_complete:
  ${endIf}
!macroend

!macro customUnInstall
  ; Do not remove registration during an update.
  ${ifNot} ${isUpdated}
    ; Remove only Pages-owned Open With values. Never write or delete UserChoice.
    DeleteRegValue HKCU "Software\Classes\.docx\OpenWithProgids" "Brightdesk.Pages.Document"
    DeleteRegKey /ifempty HKCU "Software\Classes\.docx\OpenWithProgids"
    DeleteRegValue HKCU "Software\Classes\.txt\OpenWithProgids" "Brightdesk.Pages.Text"
    DeleteRegKey /ifempty HKCU "Software\Classes\.txt\OpenWithProgids"
    DeleteRegValue HKCU "Software\Classes\.md\OpenWithProgids" "Brightdesk.Pages.Markdown"
    DeleteRegKey /ifempty HKCU "Software\Classes\.md\OpenWithProgids"
    DeleteRegValue HKCU "Software\Classes\.html\OpenWithProgids" "Brightdesk.Pages.HTML"
    DeleteRegKey /ifempty HKCU "Software\Classes\.html\OpenWithProgids"
    DeleteRegValue HKCU "Software\Classes\.bdesk\OpenWithProgids" "Brightdesk.Pages.Project"
    DeleteRegKey /ifempty HKCU "Software\Classes\.bdesk\OpenWithProgids"

    DeleteRegKey HKCU "Software\Classes\Brightdesk.Pages.Document"
    DeleteRegKey HKCU "Software\Classes\Brightdesk.Pages.Text"
    DeleteRegKey HKCU "Software\Classes\Brightdesk.Pages.Markdown"
    DeleteRegKey HKCU "Software\Classes\Brightdesk.Pages.HTML"
    DeleteRegKey HKCU "Software\Classes\Brightdesk.Pages.Project"
    DeleteRegKey HKCU "Software\Classes\Applications\Brightdesk Pages.exe"
  ${endIf}
!macroend
