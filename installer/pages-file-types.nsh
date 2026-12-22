; Offers Brightdesk Pages under "Open with" in Windows for the files it can open.
; It never changes which program opens a file that already has one, such as Word for .docx.
; SHCTX is this person or the whole computer, as chosen in the installer.

!include LogicLib.nsh

!macro offerPagesFor EXT KIND LABEL
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Pages.${KIND}" "" "${LABEL}"
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Pages.${KIND}\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Pages.${KIND}\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "Brightdesk.Pages.${KIND}" ""
!macroend

!macro forgetPagesFor EXT KIND
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "Brightdesk.Pages.${KIND}"
  DeleteRegKey /ifempty SHCTX "Software\Classes\.${EXT}\OpenWithProgids"
  DeleteRegKey /ifempty SHCTX "Software\Classes\.${EXT}"
  DeleteRegKey SHCTX "Software\Classes\Brightdesk.Pages.${KIND}"
!macroend

; Windows looks at the list of file types again.
!macro tellWindowsAboutFileTypes
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customInstall
  !insertmacro offerPagesFor "docx" "Docx" "Word document"
  !insertmacro offerPagesFor "doc" "Doc" "Word 97-2003 document"
  !insertmacro offerPagesFor "txt" "Text" "Text document"
  !insertmacro offerPagesFor "md" "Markdown" "Markdown document"
  !insertmacro offerPagesFor "tex" "Latex" "LaTeX document"
  !insertmacro offerPagesFor "html" "Html" "HTML document"
  !insertmacro offerPagesFor "bdesk" "Project" "Brightdesk project"
  ; A Brightdesk project has no other program, so Pages opens it unless something else already does.
  Push $R9
  ReadRegStr $R9 SHCTX "Software\Classes\.bdesk" ""
  ${If} $R9 == ""
    WriteRegStr SHCTX "Software\Classes\.bdesk" "" "Brightdesk.Pages.Project"
  ${EndIf}
  Pop $R9
  !insertmacro tellWindowsAboutFileTypes
!macroend

!macro customUnInstall
  Push $R9
  ReadRegStr $R9 SHCTX "Software\Classes\.bdesk" ""
  ${If} $R9 == "Brightdesk.Pages.Project"
    DeleteRegValue SHCTX "Software\Classes\.bdesk" ""
  ${EndIf}
  Pop $R9
  !insertmacro forgetPagesFor "docx" "Docx"
  !insertmacro forgetPagesFor "doc" "Doc"
  !insertmacro forgetPagesFor "txt" "Text"
  !insertmacro forgetPagesFor "md" "Markdown"
  !insertmacro forgetPagesFor "tex" "Latex"
  !insertmacro forgetPagesFor "html" "Html"
  !insertmacro forgetPagesFor "bdesk" "Project"
  !insertmacro tellWindowsAboutFileTypes
!macroend
