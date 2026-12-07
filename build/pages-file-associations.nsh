!macro customInstallMode
  ; Pages registers file-open choices in HKCU, so keep installation per-user.
  StrCpy $isForceCurrentInstall "1"
!macroend

!macro customInstall
  ; Register Pages as an Open With option for this Windows user only.
  ; Do not write extension default values or UserChoice hashes.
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
  WriteRegStr HKCU "Software\Classes\Applications\Brightdesk Pages.exe\shell\open\command" "" "$\"$INSTDIR\Brightdesk Pages.exe$\" $\"%1$\""
!macroend

!macro customUnInstall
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
!macroend
