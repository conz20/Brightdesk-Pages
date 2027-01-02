# Brightdesk Pages

<p align="center"><img src="assets/brand/brightdesk-logo.svg" alt="Brightdesk logo" width="420"></p>
<p align="center"><img src="assets/icons/pages.svg" alt="Brightdesk Pages application icon" width="112" height="112"></p>

<p align="center"><strong>Create letters, reports and formatted documents.</strong></p>

<p align="center"><a href="https://raw.githubusercontent.com/conz20/Brightdesk-Pages/main/assets/previews/pages-workspace.svg"><img src="assets/previews/pages-workspace.svg" alt="Brightdesk Pages window with sample content" width="100%"></a></p>

<p align="center"><sub>Select the picture to open it full size.</sub></p>

> **Drawn from the real product.** This is a vector drawing of the Brightdesk Pages window as it was on 21 December 2026, running from source on Linux with made-up sample content. It is not a verified screenshot of an installed copy.

Brightdesk Pages is a dedicated desktop application within the independent Brightdesk Office Suite. It uses the shared Brightdesk design language and opens directly into Pages.

## Shared Brightdesk design standard

This product follows the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md) for branding, icon usage, layout, responsive behaviour and accessibility.



### Live interaction motion

The shared motion stylesheet now animates the entry of the document and product workspaces, the Get apps and Languages views, and native disclosure-panel content. Product buttons use the shared timing and easing scale while preserving the existing horizontal navigation hover treatment. Update checks and downloads show a decorative loading spinner beside the live status text; presentation mode uses the shared open/close overlay and closes immediately when reduced motion is requested.

## Shared motion foundation

This product bundles the canonical Brightdesk motion stylesheet locally at `src/motion.css`, loaded after `src/design-system.css`. Existing product controls use the shared fast timing and standard easing tokens (120 ms); the shared scale also defines 180 ms and 260 ms transitions. Reusable surface, interactive-control, overlay, progress and loading-indicator primitives are available for product-owned components.

The stylesheet is packaged with the desktop product and does not load from GitHub or another network service at runtime. The `prefers-reduced-motion: reduce` setting disables the shared transitions and spinner animation. Motion does not replace keyboard focus, accessibility semantics or component-specific state handling.

## Product navigation

Brightdesk Pages is its own separate program. It opens, works and closes without Brightdesk Suite, which is only an optional launcher. Pages uses the whole window for your document: a title bar with the AutoSave switch, Save, Undo, Redo, the document name and command search, then the ribbon tabs. Language settings and update checks are in the Help tab. Windows, macOS and Linux each supply their own window buttons.

## Languages

The window of Pages, its menus and its File area can be shown in 60 languages. The nine kinds of English differ only in spelling. The help for printing is included too. Arabic, Hebrew, Persian and Urdu are shown right to left.

| No. | Language | No. | Language | No. | Language |
| ---: | --- | ---: | --- | ---: | --- |
| 1 | English (Australia) | 21 | French (France): Français (France) | 41 | Persian: فارسی |
| 2 | English (United States) | 22 | German (Germany): Deutsch (Deutschland) | 42 | Polish: Polski |
| 3 | English (United Kingdom) | 23 | Greek: Ελληνικά | 43 | Portuguese (Brazil): Português (Brasil) |
| 4 | English (Canada) | 24 | Gujarati: ગુજરાતી | 44 | Punjabi: ਪੰਜਾਬੀ |
| 5 | English (New Zealand) | 25 | Hausa | 45 | Romanian: Română |
| 6 | English (Ireland) | 26 | Hebrew: עברית | 46 | Russian: Русский |
| 7 | English (South Africa) | 27 | Hindi: हिन्दी | 47 | Sinhala: සිංහල |
| 8 | English (India) | 28 | Hungarian: Magyar | 48 | Slovak: Slovenčina |
| 9 | English (Singapore) | 29 | Igbo: Asụsụ Igbo | 49 | Spanish (Spain): Español (España) |
| 10 | Amharic: አማርኛ | 30 | Indonesian: Bahasa Indonesia | 50 | Swahili: Kiswahili |
| 11 | Arabic: العربية | 31 | Italian: Italiano | 51 | Swedish: Svenska |
| 12 | Bengali: বাংলা | 32 | Japanese: 日本語 | 52 | Tamil: தமிழ் |
| 13 | Burmese: မြန်မာ | 33 | Kannada: ಕನ್ನಡ | 53 | Telugu: తెలుగు |
| 14 | Chinese (Simplified): 简体中文 | 34 | Khmer: ខ្មែរ | 54 | Thai: ไทย |
| 15 | Chinese (Traditional): 繁體中文 | 35 | Korean: 한국어 | 55 | Turkish: Türkçe |
| 16 | Czech: Čeština | 36 | Malay: Bahasa Melayu | 56 | Ukrainian: Українська |
| 17 | Danish: Dansk | 37 | Malayalam: മലയാളം | 57 | Urdu: اردو |
| 18 | Dutch: Nederlands | 38 | Marathi: मराठी | 58 | Vietnamese: Tiếng Việt |
| 19 | Filipino | 39 | Nepali: नेपाली | 59 | Yoruba: Yorùbá |
| 20 | Finnish: Suomi | 40 | Norwegian: Norsk bokmål | 60 | Zulu: isiZulu |

- **Words typed while a Word document is opening are saved**: Pages now compares a Word document with how it opened. Before, words typed in the first moment could be left out when saving to Word, without a warning. The offline check types at that exact moment, in a letter with a table and in a plain letter.
- **Installer security fix (plist)**: the installer maker now uses plist 6.0.0, which fixes the binary parser problem GHSA-rwwr-mcmf-whxp. `tests/plist-security.test.js` keeps it that way until electron-builder ships the fix itself.
- **Follows this computer the first time it opens.** Pages reads the computer's own language and region (never the internet, an address or any online service) and sets four things: the menu language, the spelling language, the dictation language and a typing font for that language's writing system. Each can be changed under Help, Languages, and a choice the person makes is kept: detection never changes it again. **Use this computer's language** on the same page follows the computer once more. Somebody who already used Pages before keeps their settings.
- When the computer's language has no menus yet, the menus are in English and the language page says so. Spelling, dictation and the font are still set where this copy has them. Dictate in this product has offline speech files for 19 languages (English, Bahasa Indonesia, Bahasa Melayu, Deutsch, Español, Français, Italiano, Nederlands, Polski, Português, Svenska, Tiếng Việt, Türkçe, Русский, Українська, ไทย, 中文, 日本語, 한국어). For any other language, dictation types English and the language page says dictation in that language is not available offline yet; the rest keeps working.
- The typing font is chosen only from fonts already on this computer, such as Noto Sans Thai, Noto Sans Arabic or Noto Sans JP. A free font that needs a download is only suggested by name; it is downloaded from the Brightdesk-Fonts catalogue only if the person chooses it.
- `src/language-catalogue.json` lists 108 languages: the ones offered by [Microsoft 365 Apps](https://learn.microsoft.com/en-us/microsoft-365-apps/deploy/overview-deploying-languages-microsoft-365-apps) (all 95) and by [Google](https://support.google.com/accounts/answer/32047?hl=en) ([Docs](https://support.google.com/docs/answer/187189?hl=en)), plus Amharic, Burmese, Khmer and seven more kinds of English, which Brightdesk added, with the writing systems a font needs for each. Menus are shown in 65 of them so far (56 translated, such as Portuguese (Portugal) using the Brazilian wording, and 9 kinds of English); the other 43 show English menus until their translations are added. The catalogue marks each translated menu as machine-made and not yet checked by a native speaker. `src/language-detection.js` makes the choices and is tested in `tests/language-detection.test.js` and, in the real window, `tests/language-detection.e2e.test.js`.
- Command search finds a command by its name in the chosen language and by its English name.
- Only the window is translated. Documents, file names and your own style names stay as you wrote them.
- **Not yet read by native speakers.** The translations were written by an AI assistant. Corrections are welcome.
- Messages are translated too: the notes at the bottom of the window, update messages and the questions Pages asks in a small window, such as "Discard this recovery copy?". A name inside a message, such as a style, a voice or an error from the computer, stays as it was written.
- Hover tips are translated too, including the longer button tips and explanations, the tips of the picture and table tools and the version line under Help. A keyboard shortcut in a tip stays as it is, such as (Ctrl+Alt+M).
- The start page is translated too: every template's name, group, description and list of what is inside. The words inside documents made from a template stay as they are.
- The Print page, Save as, Info, Share, Export and Options are translated too, and so are the recovery message and the windows for diagrams, charts, drawing, WordArt, equations, signatures, labels, tab stops, passwords, inspecting and comparing. Every ready-made shape has a name in every language and is found by that name or its English one. The Fonts window is translated too. Names of fonts, of their styles (such as Semi Bold) and of the single icons stay in English, and so do the words that find an icon.
- A document without a name is called "Untitled document" in the chosen language. A name you type is never translated.
- **Menus in every language:** Save as Word file, the Find and replace panel and the font list button are translated too.
- **Template search in every language:** a template is found by the words shown in the chosen language, and by its English name.
- **Clearer wording:** the label Colour now names a colour to choose in the eight languages where it meant “in colour”, and the start page calls New by its own name in Greek, Tamil and Urdu.
- **Your own templates in every language:** the buttons, notes and questions for importing, checking and removing your own templates are translated too.
- **Still in English:** names of single icons, and a few messages of the older shared screens.
- In Arabic the window runs from right to left. The document area keeps its left-to-right layout.

The words are in `src/window-words/`, one file for each language, and `src/window-words.js` shows them. The tests fail when a word, or a blank such as `{count}`, is missing. Do not change the four oldest files in `src/languages/`: Pages refuses an installed language file that differs from its own.

Pages is connected to [Brightdesk-Localization](https://github.com/conz20/Brightdesk-Localization), which holds the wording of every Brightdesk product. New words added here reach it each day by themselves. Corrections from translators come back with `npm run words:update`, which changes only `src/window-words/`; run `npm test` afterwards and open a pull request. This is a developer step: the installed product already contains its words and needs no internet for them.

## Fonts and text sizes

The Font and Font size boxes are drop-down lists you can scroll through or type in. Select some text, then choose its font and size from the Home ribbon. Printing, PDF and Word files keep both. A Word file you open shows the fonts and sizes Word would use, whether they were chosen for the words or come from a style, a table style (including what it sets for a header or total row, the first or last column, and alternating bands of rows or columns), the theme or the document's defaults. Chinese, Japanese and Korean text, and right-to-left and other complex scripts such as Arabic, Hebrew, Thai and Hindi, keep the separate fonts Word gives them, and keep them when saved to Word again. Where Word marks words for an East Asian or complex-script font (a font hint), curly quotes, dashes, accented letters, Greek and Cyrillic in them take that font too, as in Word. If the computer does not have Calibri, Cambria, Arial, Times New Roman, Courier New, Georgia or Aptos, a built-in free font is drawn instead and the document keeps the name.

- The list holds about 2,070 free fonts: Google Fonts, Microsoft's open fonts, and fonts from SIL Global, Noto and other publishers. Fonts already on the computer appear too, including Aptos and other Microsoft fonts. Brightdesk never copies or supplies Microsoft's proprietary fonts.
- Type the name of a language, in English or as its speakers write it, to see the fonts that suit it. More than 120 languages are listed.
- 160 font families are built in and work offline straight away, with at least one for every language in the list. They include free fonts with the same letter widths as Calibri, Cambria, Arial, Times New Roman, Courier New and Georgia.
- A cloud with a down arrow marks a font that is online. Choose its name to use it straight away while connected; it takes a moment to load each time. Click the cloud to download it: the cloud goes, and the font then also works offline in every Brightdesk product.
- **More fonts…** opens a larger view to preview, compare and install fonts.
- Windows that ask for a name or an answer have their normal size and spacing again. The font window no longer changes them.

The shared code in `src/vendor/brightdesk-fonts` and `src/vendor/brightdesk-type-preview` is copied from those repositories. `src/vendor/fonts-vendored.json` records the exact versions. Change it there, not here.

## Cross-platform consistency

The Windows, macOS and Linux editions use the same approved Brightdesk interface and supported product scope. Shared layout, typography, spacing, component states and navigation follow the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md). This product's original icon and approved accent remain the same on every operating system. Only operating-system integrations such as window controls, native file dialogs, keyboard conventions and package formats may adapt to platform conventions. The font tests run on Windows, macOS and Linux for every change to the source or tests (`.github/workflows/font-checks.yml`), and each pull request shows their results. When a document names a Windows or Office font the computer does not have, such as Verdana, Segoe UI, Consolas or Meiryo, a built-in free look-alike is drawn in its place and the document keeps the name. Segoe UI is drawn with Microsoft's own open-licence Selawik, which is built in. Inconsolata, Chakra Petch, Ubuntu Sans, Ubuntu Sans Mono and the Tibetan fonts Jomolhari and Uchen from Google Fonts can now be downloaded as well. Seven more Google Fonts families can be downloaded too: Cal Sans Text UI, Google Sans Gurage, Google Sans Khmer Loopless, Google Sans Lao Loopless, Google Sans Thai Loopless, Metropolitan Line and Sistype. When no font matches what you type in the font box, it says so straight under the box. The full font browser says so too. Typing a size that is not in the size list now says so too. As in Word, a font, size, colour or highlight chosen with nothing selected is used for the next words you type at the cursor, and the font boxes show it until you move the cursor. This includes words entered with an input method, such as for Chinese, Japanese or Korean. While Track Changes is on, select the words first, so everything typed stays tracked.

| Operating system | Configured package targets |
| --- | --- |
| Windows | x64 NSIS installer (.exe) |
| macOS | Universal disk image (.dmg), package installer (.pkg) and archive (.zip) |
| Linux | x64 AppImage (.AppImage) and Debian package (.deb) |

- The Linux installer build installs the ALSA sound headers (`libasound2-dev`) first, because the dictation part is compiled against them.

These are configured build targets, not confirmation that a package has passed its native build, installation, upgrade and removal checks. Each operating system must pass its own release verification before its download is described as available.


**Updates and removal:** The approved product version and feature scope must remain aligned across all operating systems. Update packages must come from the same tested release. Native installation and removal controls can differ by operating system, but the expected outcome is consistent: remove the product without silently deleting local project data. Do not claim update, upgrade or uninstall verification for an operating system until its native workflow has passed.

## Keyboard shortcuts

Press F1 (Fn+F1 on a Mac) to see this list while you work.

| What it does | Mac | Windows | Linux |
| --- | --- | --- | --- |
| **Text** |  |  |  |
| Bold | Cmd+B | Ctrl+B | Ctrl+B |
| Italic | Cmd+I | Ctrl+I | Ctrl+I |
| Underline | Cmd+U | Ctrl+U | Ctrl+U |
| Subscript | Cmd+= | Ctrl+= | Ctrl+= |
| Superscript | Cmd+Shift+= or Cmd++ | Ctrl+Shift+= or Ctrl++ | Ctrl+Shift+= or Ctrl++ |
| Larger text | Cmd+Shift+. or Cmd+\] | Ctrl+Shift+. or Ctrl+\] | Ctrl+Shift+. or Ctrl+\] |
| Smaller text | Cmd+Shift+, or Cmd+\[ | Ctrl+Shift+, or Ctrl+\[ | Ctrl+Shift+, or Ctrl+\[ |
| Clear formatting | Cmd+Space \* | Ctrl+Space | Ctrl+Space |
| Change between lowercase, UPPERCASE and Capitals | Shift+Fn+F3 | Shift+F3 | Shift+F3 |
| All capital letters | Cmd+Shift+A | Ctrl+Shift+A | Ctrl+Shift+A |
| Strikethrough | Cmd+Shift+X | Ctrl+Shift+X | Ctrl+Shift+X |
| Copy how text looks | Cmd+Option+C | Ctrl+Alt+C | Ctrl+Alt+C |
| Highlight colour | Cmd+Option+H | Ctrl+Alt+H | Ctrl+Alt+H |
| **Paragraphs** |  |  |  |
| Align left | Cmd+L | Ctrl+L | Ctrl+L |
| Centre | Cmd+E | Ctrl+E | Ctrl+E |
| Align right | Cmd+R | Ctrl+R | Ctrl+R |
| Justify | Cmd+J | Ctrl+J | Ctrl+J |
| Increase indent | Cmd+M | Ctrl+M | Ctrl+M |
| Decrease indent | Cmd+Shift+M | Ctrl+Shift+M | Ctrl+Shift+M |
| Bullets | Cmd+Shift+L | Ctrl+Shift+L | Ctrl+Shift+L |
| Single line spacing | Cmd+1 | Ctrl+1 | Ctrl+1 |
| 1.5 line spacing | Cmd+5 | Ctrl+5 | Ctrl+5 |
| Double line spacing | Cmd+2 | Ctrl+2 | Ctrl+2 |
| Normal style | Cmd+Shift+N | Ctrl+Shift+N | Ctrl+Shift+N |
| Heading 1 | Cmd+Option+1 | Ctrl+Alt+1 | Ctrl+Alt+1 |
| Heading 2 | Cmd+Option+2 | Ctrl+Alt+2 | Ctrl+Alt+2 |
| Heading 3 | Cmd+Option+3 | Ctrl+Alt+3 | Ctrl+Alt+3 |
| Show paragraph marks | Cmd+Shift+8 | Ctrl+Shift+8 | Ctrl+Shift+8 |
| Go to the next tab stop, table box or list level | Tab | Tab | Tab |
| Back to the table box or list level before | Shift+Tab | Shift+Tab | Shift+Tab |
| **Add to the document** |  |  |  |
| Page break | Cmd+Return | Ctrl+Enter | Ctrl+Enter |
| Column break | Cmd+Shift+Return | Ctrl+Shift+Enter | Ctrl+Shift+Enter |
| New line in the same paragraph | Shift+Return | Shift+Enter | Shift+Enter |
| Link | Cmd+K | Ctrl+K | Ctrl+K |
| Bookmark | Cmd+Shift+Fn+F5 | Ctrl+Shift+F5 | Ctrl+Shift+F5 |
| Put in the Quick Part whose name is in front of the cursor | Fn+F3 | F3 | F3 |
| Save the chosen text as a Quick Part | Option+Fn+F3 | Alt+F3 | Alt+F3 |
| Mark the chosen words for the index | Option+Shift+X | Alt+Shift+X | Alt+Shift+X |
| Equation | Option+= | Alt+= | Alt+= |
| Chart | Option+Fn+F1 | Alt+F1 | Alt+F1 |
| Footnote | Cmd+Option+F | Ctrl+Alt+F | Ctrl+Alt+F |
| Endnote | Cmd+Option+D \* | Ctrl+Alt+D | Ctrl+Alt+D |
| Page number | Option+Shift+P | Alt+Shift+P | Alt+Shift+P |
| Today's date | Option+Shift+D | Alt+Shift+D | Alt+Shift+D |
| The time now | Option+Shift+T | Alt+Shift+T | Alt+Shift+T |
| Space that does not break | Cmd+Shift+Space | Ctrl+Shift+Space | Ctrl+Shift+Space |
| Long dash | Cmd+Option+- | Ctrl+Alt+- | Ctrl+Alt+- |
| Three dots | Cmd+Option+. | Ctrl+Alt+. | Ctrl+Alt+. |
| Registered sign | Cmd+Option+R | Ctrl+Alt+R | Ctrl+Alt+R |
| Trade mark sign | Cmd+Option+T | Ctrl+Alt+T | Ctrl+Alt+T |
| Copyright sign | Cmd+Option+G | Ctrl+Alt+G | Ctrl+Alt+G |
| **Find and review** |  |  |  |
| Find | Cmd+F | Ctrl+F | Ctrl+F |
| Replace | Cmd+H | Ctrl+H | Ctrl+H |
| Go to a page | Cmd+G or Fn+F5 | Ctrl+G or F5 | Ctrl+G or F5 |
| Spell check | Fn+F7 | F7 | F7 |
| Grammar | Option+Fn+F7 | Alt+F7 | Alt+F7 |
| Thesaurus | Shift+Fn+F7 | Shift+F7 | Shift+F7 |
| New comment | Cmd+Option+M | Ctrl+Alt+M | Ctrl+Alt+M |
| Track changes | Cmd+Shift+E | Ctrl+Shift+E | Ctrl+Shift+E |
| Word count | Cmd+Shift+G | Ctrl+Shift+G | Ctrl+Shift+G |
| Read aloud | Cmd+Option+Space \* | Ctrl+Alt+Space | Ctrl+Alt+Space |
| Select all | Cmd+A | Ctrl+A | Ctrl+A |
| **Letters to many people** |  |  |  |
| Select recipients | Option+Shift+E | Alt+Shift+E | Alt+Shift+E |
| Insert merge field | Option+Shift+F | Alt+Shift+F | Alt+Shift+F |
| Preview letters | Option+Shift+K | Alt+Shift+K | Alt+Shift+K |
| Finish and merge | Option+Shift+N | Alt+Shift+N | Alt+Shift+N |
| **View** |  |  |  |
| Print layout | Cmd+Option+P | Ctrl+Alt+P | Ctrl+Alt+P |
| Outline | Cmd+Option+O | Ctrl+Alt+O | Ctrl+Alt+O |
| Draft | Cmd+Option+N | Ctrl+Alt+N | Ctrl+Alt+N |
| Split the window | Cmd+Option+S | Ctrl+Alt+S | Ctrl+Alt+S |
| Zoom to 100% | Cmd+0 | Ctrl+0 | Ctrl+0 |
| Macros | Option+Fn+F8 | Alt+F8 | Alt+F8 |
| New document | Cmd+N | Ctrl+N | Ctrl+N |
| **Everywhere** |  |  |  |
| Save | Cmd+S | Ctrl+S | Ctrl+S |
| Open a file | Cmd+O | Ctrl+O | Ctrl+O |
| Print | Cmd+P | Ctrl+P | Ctrl+P |
| Options | Cmd+, | Ctrl+, | Ctrl+, |
| Undo | Cmd+Z | Ctrl+Z | Ctrl+Z |
| Redo | Cmd+Y | Ctrl+Y | Ctrl+Y |
| Cut | Cmd+X | Ctrl+X | Ctrl+X |
| Copy | Cmd+C | Ctrl+C | Ctrl+C |
| Paste | Cmd+V | Ctrl+V | Ctrl+V |
| Search for a command | Option+Q | Alt+Q | Alt+Q |
| Show or hide the ribbon | Cmd+Fn+F1 | Ctrl+F1 | Ctrl+F1 |
| Move to the next part of the window | Fn+F6 | F6 | F6 |
| Move to the previous part of the window | Shift+Fn+F6 | Shift+F6 | Shift+F6 |
| Save as, or export | Fn+F12 | F12 | F12 |
| Close the window | Cmd+W | Ctrl+W | Ctrl+W |
| Start or stop dictation | Option+\` | Alt+\` | Alt+\` |
| Show this list | Fn+F1 | F1 | F1 |
| Open a tab | No shortcut | Alt and the letter of the tab | Alt and the letter of the tab |

\* macOS normally uses these keys itself. To use them here, turn off the macOS one in System Settings > Keyboard > Keyboard Shortcuts.

Some Linux desktops also keep a few Alt and Ctrl+Alt keys for themselves. You can change those in the settings of the desktop.

## Current first-use workflows

- Open File to access New, Open, Save, Save project as, Export, Export PDF and Print, plus local document information. Use Alt+F for File, Ctrl/Command+N for New and Ctrl/Command+P for Print.
- Use New document to start a blank document; Pages asks to save non-empty work as a separate Brightdesk project first.
- Turn AutoSave on or off in the title bar. When it is on, changes are kept on this device by themselves. When it is off, changes wait until you choose Save, and Pages asks before closing with unsaved changes. A recovery copy is still kept in case the program stops suddenly.
- Save, Undo and Redo from the title bar without changing ribbon tabs.
- Select text with the mouse and a small formatting bar appears just above it, as in Word: the font and font size boxes with the same font list as the ribbon, larger and smaller text, format painter, bold, italic, underline, highlight and text colour, bullets, numbering and clear formatting. It uses the same commands as the ribbon and goes away when you type, click elsewhere or scroll.
- Right-click the document as in Word: the formatting bar shows above the menu, and the menu has spelling fixes, Cut, Copy and Paste, then Link and New comment.
- Use Cut, Copy, Paste, text colour, highlight, strikethrough, subscript, superscript, indents and line spacing from the Home tab. Alignment, spacing, indents and colours are kept when a document is reopened.
- When a file cannot be opened or saved, Pages says why in plain words and in the chosen language: it is damaged, too large, missing or in use, or the disk is full.
- Word files with a leftover part from another program open. Some files made with Google Docs have one. They used to be refused as damaged.
- Very complicated Word files, such as ones with more than 12 tables inside each other, open instead of being refused. When the usual readers cannot open a file, the document engine on this computer reads it, and Pages says that pictures and some layout may be missing. Damaged files, files with unsafe content and files with a password are not opened this way.
- A heading is never left alone at the bottom of a page: it goes to the next page with the text under it, on the screen, on paper and in a PDF. Only when the two do not fit on one page together does it stay. Headings at the bottom of a column can still be alone.
- When you only change words in a Word file you opened, saving it as Word writes just those words into the original file, without a warning. Bold words, lists, tables and everything Pages does not show stay as they were. Other changes, such as a new paragraph or a different look, still ask first.
- Open plain text files (.txt). Each line is a paragraph and spaces keep their place. Text files used to open as one long paragraph.
- Open Markdown files (.md) with real headings, lists, tables, quotes, links, code and footnotes. Lines without an empty line between them are one paragraph, as Markdown says. Pictures from the web are not fetched: their name is shown, with the link. Lists inside numbered lists now keep their level when a document is saved as Markdown.
- Open a Word document, a Brightdesk project, text, Markdown, LaTeX or HTML from the computer: with "Open with", by dropping it on the Pages icon, or by double-clicking when Pages is the chosen program. The document that was open goes to the recent documents first. Installing Pages never changes which program opens your Word files. The AppImage for Linux is not added to "Open with", because it is not installed.
- Pages has one window. Starting it again shows that window, so two copies can no longer save over each other's work.
- Search commands from the title bar and run the one you choose.
- Move around with the Navigation pane's Headings, Pages and Results views.
- Collapse or expand the ribbon with its control, Ctrl+F1 or by double-clicking a tab; the display preference is stored locally on this device. While it is collapsed, clicking a tab opens its commands over the page, just under the tabs, until a command is used, you click elsewhere or press Escape.
- Move between ribbon tabs with the Left/Right Arrow keys, or jump to the first/last tab with Home and End.
- The ribbon always fits the window: when it is narrow, galleries show fewer samples, small buttons keep only their icons (their names stay as tips), then whole groups fold into one button that opens them.
- Write and format documents with headings, lists, tables and the existing document editor.
- Click the page and start typing in a new, empty document. Its first line is made for you as soon as you click or press a key.
- Choose any font in the Font list on the Home ribbon. These always come with Pages: Inter, Source Sans 3, Source Serif 4, JetBrains Mono, Roboto, Open Sans, IBM Plex Sans, Playfair Display, Carter One, Archivo and Geist Mono. Pages loads 27 original TTF files locally, including five additional Google Fonts families and the Archivo and Geist Mono variable families, saves selected font family and point-size formatting with the document, and works offline without a remote font service or system-wide font installation. The font-family selector also recognises Aptos, Aptos Display, Aptos Mono, Aptos Narrow and Aptos Serif when the user has independently installed those Microsoft fonts on the operating system. Aptos binaries are not included, copied, embedded or downloaded by Brightdesk because the supplied Microsoft Aptos EULA grants no redistribution/sublicensing rights and the files carry the Restricted License Embedding flag.
- Browse a document outline of Heading 1–3 paragraphs, search headings and jump to a selected section.
- Find text locally and use Find next, Replace and Replace all, with match-case and whole-word options. The match count always describes the document on screen, even when a search was typed before the document finished opening.
- Use the Home style gallery for Normal, No Spacing, Heading 1, Title, Heading 2 and Subtitle paragraph styles.
- Export Heading 1–3 paragraphs to DOCX using the corresponding Word heading styles.
- Use the View ruler to measure the selected page width and margins in centimetres.
- Choose a Brightdesk, Editorial or Modern document design preset, set Draft or Confidential watermarks, and adjust page colour and border.
- Insert or refresh a linked table of contents from Heading 1–3 paragraphs.
- Choose Light, Dark or Use system setting in the View tab. Use system setting follows the light or dark setting of Windows, macOS or Linux. In dark mode the document page turns dark too; printing and PDFs keep the light look.
- See the document name and save state in the title bar, and the page, word count, proofing language, Focus and zoom in the status bar.
- Use local Read Aloud controls when the operating system provides a local speech voice.
- Insert a cover page, blank page, table, picture, link, drop cap, symbol, caption and page numbers.
- Set margins, orientation, paper size, indents and the space around paragraphs from the Layout tab.
- Use Mailings to fill a letter from a CSV list, preview every letter and save them as one PDF. The list is never saved with the document.
- Dictate in 19 languages from the Home tab, and choose the language in the dictation bar. Speech becomes text on this computer, with no internet, and no sound is kept. Accuracy differs between languages. Thai has its own speech files: on the three real Thai recordings supplied with them, they got 14% of characters wrong and the shared files got 78% wrong. That is a small test, and those recordings may favour the Thai files. If unclear sound makes the speech files repeat themselves, the repeat is typed once. Say "new line" or "new paragraph" on its own to move down.
- If Pages' own speech files cannot start, Brightdesk Voice takes over for English. It runs the Moonshine model in its own native host, which the installer carries in `native-host/dictation`, and hears the microphone itself, on this computer. `src/frame/speech-backup.js` decides when it may help: not when the microphone is missing or not allowed, and not in copies without that folder, such as Intel Macs. It has been checked in Brightdesk Voice's own CI with synthetic speech, not yet inside an installed Pages.
- Use the bottom bar for pages, words, spelling, proofing language, an accessibility check, Focus, four views (Print layout, Web layout, Outline, Draft) and zoom. Zoom enlarges the whole page and never changes the printed document.
- Right-click the bottom bar to choose what it shows. Tick or untick page number, word count, spelling, language, accessibility, Caps Lock, Num Lock, Focus, views and zoom. The choice is remembered on this device.
- Copy formatting with Format painter, change case, sort paragraphs and show paragraph marks from the Home tab.
- Use File for New, Open, Info, Save, Save as, Print, Share, Export and Options. New and Open put the document you had aside, and Recent brings it back. The newest 50 are kept on this computer.
- Print from File or with Ctrl+P. Choose the printer, copies, pages, one or both sides, collating, direction, paper size, margins, pages per sheet and colour, with a preview of the real paper. Choose Save as PDF instead of a printer to keep a file.
- **Help with printing**, next to the Print button, explains the Print page and what to do when a printer is paused, offline or not taking jobs. It works offline and in every language of the window. A PDF that is saved from the Print page replaces an older one only when it is complete.
- The Print page starts with the default printer of the computer and says when a printer is paused or offline. It leaves out colour or two-sided printing when the printer has said it cannot do them, takes margins of your own in centimetres, and opens the printer settings of the computer to add a printer. What comes out of the printer is the same paper as the preview.
- The preview can also fit its width. A printer that refuses jobs is named, nothing is said to be sent to it, and a job for a paused or offline printer is said to wait. The state under the printer's name follows the printer after each job, and a printer that is gone says "Not found".
- **Keyboard shortcuts** for text, paragraphs, notes, signs, finding, reviewing and views, with the whole list under F1 and the keys shown on each button. **Endnotes** that number themselves.
- Each button's tip shows its keyboard shortcut once. Tips that already named their keys used to show them twice (`tests/shortcut-tips-once.test.js`).
- **More keyboard shortcuts**: Alt and a letter opens a tab, strikethrough, page numbers, read aloud and letters to many people, F12 for Save as or export, Ctrl+W to close, and Alt+` to start dictation.
- **Your own keyboard shortcuts**: in the F1 list, Change gives a command new keys, and Pages says if those keys already do something else. Your choice is kept on this computer, with Reset for one command and Reset all shortcuts (`tests/frame-own-shortcuts.test.js`, `tests/pages-own-shortcuts.e2e.test.js`).
- **Initials and links**: under File, Options, **General options** has **Initials** next to your name. Comments show them, and a Word file gets them too. Until you write your own, they are the first letters of your name. Under **Advanced**, **Hold Ctrl or Command to follow a link** decides how a cross-reference is followed: with the key, or with a plain click when it is off (`tests/pages-initials.e2e.test.js`).
- **Print in reverse order**: under File, Options, **Print** has **Print pages in reverse order**, so the first page is on top of the pile. Both sides of a sheet, and pages that share a sheet, stay together. The preview and a saved PDF keep the usual order (`tests/pdf-order.test.js`).
- **Your own ribbon**: under File, Options, **Customise the ribbon** has two lists, as in Word. **Choose commands from** has every button of Pages, and **Your ribbon** has the tabs. A tick shows or hides a tab (Home always stays), the arrows change the order of the tabs, and **New tab**, **New group**, **Add**, **Remove** and **Rename** make up to 10 tabs of your own. A button on your own tab presses the real one, even when its usual tab is hidden. **Import/Export** keeps your ribbon in a file, and **Reset** goes back to the usual one (`tests/pages-own-ribbon.test.js`, `tests/pages-own-ribbon.e2e.test.js`).
- **Corrections while you type**: curly quotes, common English slips such as "teh", capitals at the start of a sentence, dashes and signs such as ©. Type - , 1. or # and a space to start a list or a heading. Undo takes back only the correction. Each kind can be turned off in File, Options. Nothing is corrected while changes are being tracked.
- **More formats**: save a copy as OpenDocument text (.odt), Rich Text (.rtf), Markdown (.md) or plain text (.txt) from File, Export. These copies hold the finished text, with tracked changes accepted and without comments. Rich Text holds PNG and JPEG pictures only.
- **Headers and footers**: words on the left, in the middle and on the right of every page, with the page number, number of pages, today's date and document name filled in by themselves. The first page can be left empty. Use Insert, Header or Footer, or double-click the top or bottom of a page.
- **Footnotes** at the bottom of the page that holds their number, from References or with Ctrl+Alt+F. They number themselves. Click a number or a note to change or delete it.
- **Fuller Word files**: tables, PNG, JPEG and GIF pictures, links, colours, fonts, text sizes, alignment, numbered lists, paper size, margins, headers, footers and footnotes are kept, with comments and tracked changes. Footnotes, headers and footers of a Word file are read when it is opened. WebP pictures are replaced by their description. OpenDocument and Rich Text files also keep headers, footers and footnotes.
- The caret, the selection and Undo now keep their place when the pages are laid out again after a pause.
- Pages are filled properly: the space between two paragraphs is no longer counted twice when a page is broken.
- The File page and the bottom bar menu follow Light and Dark like the rest of the window.
- Email a document from Share or Mailings. Pages opens your own email program; you choose who it goes to and press Send.
- Comment on chosen words from the Review tab or with Ctrl+Alt+M. Comments sit in a pane beside the page, where you can reply, resolve, reopen and delete them.
- Track changes from the Review tab or with Ctrl+Shift+E. Added words are underlined and deleted words are crossed out, with your name and the time. Accept or reject one change or all of them, and show all markup, no markup or the original.
- Check grammar from the Review tab. Problems are underlined in blue while you write and listed beside the page, with a button to put each one right. It works in English, without the internet, and your words stay on this computer. The checking runs in its own process, so Pages keeps answering while a very long paragraph is read.
- Look up other words and opposites with the Thesaurus (Shift+F7). Click a word to use it.
- Compare this document with another version. The differences appear as tracked changes that you can accept, reject or undo.
- Make envelopes (DL, C6, C5, US No. 10) and sheets of labels from the Mailings tab in their real sizes, for one address or a whole list of people.
- Word files you export carry the comments and tracked changes. A reply becomes another comment on the same words.
- **Columns and sections**: set a part of the document in two or three columns under one heading, start a new column, or turn one page on its side, from Layout, Columns and Breaks. Word files keep the sections and columns; the other formats keep the words and page breaks.
- **Text boxes** with the text around them, on the left, in the middle or on the right, from the Insert tab. Word files hold them as a box in its own place.
- **Shapes**: more than 150 to choose from, such as boxes, arrows, flowchart shapes, stars, banners and speech bubbles, with your own colours, size and words, from the Insert tab.
- **Charts**: type or paste numbers and draw them as columns, bars, lines, an area, a pie, a ring or dots.
- **Templates with real pictures**: 34 ready-made documents (among them resumes, letters, a report, a proposal, minutes, an invoice, a newsletter, a lesson plan, a flyer, an invitation and more) on the Home and New pages. Search or choose a group, look at every page in a large picture, then press Create. The pictures are taken from Brightdesk Pages itself, so they show what opens. They come with the product and work offline. Some carry words or figures from ArtCraft's open-source WordCraft, under the MIT licence; `THIRD_PARTY_NOTICES.md` has the credit.
- **Opens on Home, like Word**: the window starts on the Home page, with a blank file, the template pictures and recent work. Back or Esc goes straight to your work, and File > Options > Start up turns this off. A document that you start or open has the cursor in it already, so you can type straight away. If Pages changes to the computer's language while you are already typing on the first start-up, which can happen on a slower computer, the cursor stays where you are typing. `tests/start-on-home.test.js` and `tests/pages-start-typing.e2e.test.js` cover it. The page is ready to type in before the computer has finished listing its fonts, which can take many seconds; `tests/pages-slow-start.e2e.test.js` covers that, also on a computer set to another language. The page is not drawn again when they arrive, so an open font list stays open. A file you open by double-clicking it does not wait for the fonts either.
- **The empty file on top, with a real picture**: like Word, the empty file sits on its own "Start new" row above the templates on Home and New, as a large card with a picture of what opens, taken from the product itself in light and dark. `npm run templates:pictures blank` takes it again.
- **Light pictures, templates that follow your mode**: the template pictures you click on are always the light version, in light and dark mode alike. Once opened, a template follows your mode, so in dark mode it shows dark. Every template also has a `-dark` picture of how it looks in dark mode, taken by `npm run templates:pictures`.
- **Your own templates**: import a template downloaded from Microsoft, Google, Canva or any other site (.docx, .dotx, .docm or .dotm). It is checked first: the file must really be what its name says, nothing inside may try to escape the file or swell to a huge size, and files holding programs are refused. Macros, ActiveX controls and objects from other programs are removed, and links that would fetch something are dropped. The computer's own virus scanner checks it too where one can be used (Microsoft Defender on Windows, ClamAV on Linux; macOS has none a program can call). A file that fails is moved to a quarantine folder and never opened. Imported templates appear under **Your templates** on the New page with a preview, open as new work and can be removed. They are kept in this product's user-data folder (`Templates/Imported`), apart from the built-in templates, so updates and reinstalling leave them in place, and they work offline. **Find templates online** opens template websites in your web browser; Brightdesk downloads nothing itself. Every installer build checks that an imported template is still there after installing again, after uninstalling and after installing fresh, on Windows, macOS and Linux. The reasons for refusing or changing a template are shown in every language Brightdesk speaks.
- **Options** (Ctrl+comma, or Command+comma on a Mac) is a tab of File that is the same on Windows, macOS and Linux, in light and in dark. It opens with every page as a picture, in groups, and the same pages are in a list on the left. A page has headings with tick boxes, lists and buttons. **Back**, **Forward** and **Show all** are at the top with a search over all the settings. A change is seen at once: **OK** keeps it and **Cancel** puts everything back. **Accessibility** can leave keyboard shortcuts out of the tips of buttons and stop animations.
- **Quick Access Toolbar**: File, Options, **Quick Access Toolbar** has two lists too: **Add** puts a button in the title bar, **Remove** takes it away and the arrows change the order, with room for 20. **Show below the ribbon** moves the toolbar there. **Import/Export** keeps it in a file, and **Reset** brings Save, Undo and Redo back. The three dots next to the toolbar go straight there. The choices are kept on this computer (`tests/two-lists.test.js`, `tests/ribbon-page.test.js`).
- **Advanced options**: File, Options, **Advanced** has what typing does to selected text, dragging, overtype and the Insert key, how words are pasted from Pages and from other programs, bookmarks, text boundaries, crop marks, centimetres or inches, the vertical ruler and the scroll bars. **General options** has your name and a page that stays white in dark mode, **Proofing** the spelling check, **Save** how often a recovery copy is made, and **Accessibility** a quiet sound for buttons. They change the screen and the keyboard, never the document (`tests/pages-advanced-options.test.js`).
- **Forms on the Developer tab**: boxes for text, ticks, choices and dates each have a button there, next to **Protection**, which can leave only the boxes open to change.
- **Macros**: The macro buttons are on the **Developer** tab. It is hidden until **Developer** is ticked under File, Options, Customise the ribbon or Macros, and then stays on the ribbon until the tick is taken away. Choose **Record macro**, do the steps once, then choose **Stop recording**. **Pause recording** leaves out what you do until you choose **Resume recording**. **Macros** (Alt+F8) runs, changes and deletes them: every step can be moved or removed, and a macro can have a shortcut from Alt+Shift+1 to Alt+Shift+9. It records typing, moving and choosing with the keyboard, ribbon buttons and menus. As in similar programs, text chosen with the mouse is not recorded, so use Shift and the arrow keys. Track Changes and corrections work on what a macro writes. Undo takes back the steps of a macro one at a time. A macro is a list of steps, never a program, so it can do nothing that somebody could not do by hand. Macros are kept on this computer and work in every file, and never use the internet. They are not saved in files, and macros inside Office files (VBA) are never run. A step that opens a window waits until the window is closed: what is filled in there is not recorded.
- **A dark page in dark mode, like Word.** In dark mode the document shows on a dark page and automatic text turns light. Colours you or a template chose keep their look: a navy cover stays navy, fills and photos keep their real colours, and only words that would be hard to read are shown in a lighter or darker shade of their own colour. The same goes for table borders with a colour of their own and for list bullets and numbers, and for a split view opened while dark mode is on. The faint automatic gridlines on a table with no borders of its own are shown lighter in dark mode too, at least 3:1 against the dark page, on screen only; light mode keeps its usual gridlines. Printing, PDFs and saved files are never changed. `tests/pages-dark-page.test.js`, `tests/pages-dark-gridlines.test.js` and `tests/pages-dark-page.e2e.test.js` cover it.
- Selected text stays easy to read on the dark page: it shows white on a deep highlight instead of the pale highlight used on a white page.
- **Equations**: write maths the way you say it, such as x = (-b ± sqrt(b^2 - 4ac))/(2a), and see it at once. Alt+= opens it. In a Word file it is a real equation that can be changed there.
- Pictures in a Word file are no longer cut off to the height of one line in LibreOffice.
- **Draw by hand** with a pen, a marker and an eraser, using a mouse, a pen or a finger.
- Double-click a shape, chart, equation or drawing to change it. Other programs get charts, shapes and drawings as pictures.
- **Your own styles**: turn the look of a paragraph into a style with a name. Change the style and every paragraph that uses it changes too. Word files list them as real styles.
- **Tab stops** on the left, in the middle, on the right or at the decimal point, with dots, dashes or a line in between. Click the ruler or use Layout, Tabs. The Tab key now also moves through tables and lists.
- **Lists on several levels**: 1, 1.1, 1.1.1, or with letters and Roman numbers. Tab goes a level in and Shift+Tab comes back.
- **Sources**: cite books, articles and web pages in APA, MLA or Chicago style, and add a list of them that keeps itself up to date.
- **Cross-references** to a heading, figure, table or page that always show the right words and number. Captions number themselves again when one is added or taken out.
- **Picture tools**: click a picture to put text beside it, crop it, describe it or change its size with the handle.
- **Table tab** while the cursor is in a table: add and delete rows and columns, join and split boxes, drag the line between two columns, seven styles in eight colours, and a colour for single boxes.
- **Sort a table** by words, numbers or dates, and put **sums** in it, such as =SUM(ABOVE) or =B2*C2. Sums follow the numbers when they change.
- **Long tables** go on over the next pages, and their heading can come back on every page. In a document with columns or text beside pictures, a table stays in one piece.
- **Look of a picture**: brightness, contrast, colour and ten ways to recolour it. The original is kept. **Remove the background** works on this computer, without the internet.
- **Borders and shading** for paragraphs, **space between letters**, **line numbers** in the margin, and **hyphens** for long words at the end of a line in English, German, French and Spanish. Word files keep all of these.
- **WordArt**: large words in twelve looks and seven bends. **Text effects** put a shadow, a glow or an outline on ordinary words, also in Word files.
- **More than 5,000 icons** with a search box, in any colour. They work offline and come from Tabler Icons under the MIT licence.
- **Diagrams** that draw themselves from a list of words: steps, circles, trees, pyramids and more. Click one twice to change it.
- **Split the window** to see two places of a document at the same time. A click in the lower half takes the cursor to that place.
- **Index**: mark words, one place or everywhere, and add an index that keeps its page numbers right. **Table of figures** lists every caption.
- **Bookmarks** give a place a name to go to or point at. **Quick Parts** keep text you use often: type the name and press F3.
- **Boxes to fill in** for forms: text, a tick, a list to choose from or a date. Word files keep them as content controls.
- **Protection**: allow no changes, only comments, only the boxes to fill in, or only tracked changes, with or without a password. A Word file keeps the same protection without the password.
- **Save with a password** as a Word or Brightdesk file. The file is locked with AES-256, and nobody can open it without the password.
- **Inspect a document** before you share it, and take out comments, tracked changes, names and other facts. **Document properties** go into Word files.
- **Signature lines** to sign by typing or drawing. They are pictures of a signature, not digital certificates.
- **Open old Word files** (.doc, Word 97 to 2003): headings, text, lists, tables, links and PNG or JPEG pictures. **Open and save LaTeX** (.tex) with equations.
- Recover a recent unsaved copy of the active Pages document after an unexpected close; recovery data remains on this device.
- Flow content onto multiple paper pages and insert explicit page breaks. PDF export uses the selected paper size and orientation.

The print preview uses PDF.js 6.5.438 from Mozilla (Apache License 2.0), kept in `src/frame/pdfjs/` with its licence. The Print page is the shared one of [Brightdesk-Printing](https://github.com/conz20/Brightdesk-Printing/blob/main/docs/print-page.md), copied into `src/vendor/brightdesk-printing/` and never edited here. On 22 December 2026 real jobs were printed through a Linux print queue and the finished pages were compared with the preview. It has not been tried on Windows or macOS or on a physical printer yet.

The rules for hyphens come from hyphen 1.14.1 by Yevhen Tiurin (ISC licence). They come with Pages and are read from this computer only.

**DOCX import safety:** DOCX files are checked as Office Open XML ZIP packages before conversion. Imports reject malformed packages, ambiguous or trailing ZIP end records, missing required package parts, ZIP directories containing more than 20,000 entries, central directories larger than 32 MiB, ZIP part names longer than 4,096 bytes, duplicate/unsafe or traversal-based ZIP part names, internal relationship targets that escape the package root, relationship XML containing DTD declarations, and packages whose declared total uncompressed content exceeds 200 MB. The raw ZIP preflight supports ZIP64 and runs before JSZip indexes entries; it requires exactly one end record whose comment terminates at the end of the archive and validates the declared central-directory bounds. Relationship XML inspection is bounded to 2 MB per part and 8 MB in total; the existing 50 MB source-file limit also applies. This is a defensive import boundary, not a guarantee of full DOCX fidelity or malware detection. Pages also inspects the package for content that the current conversion pipeline does not reliably preserve—such as tracked changes, comments, notes, headers/footers, tables, list numbering, links, page layout, pictures, charts, embedded fonts, embedded objects and external links—and lists what it finds under File, Info, Check compatibility, as Word does. Nothing covers the page. Parts that every Word file carries, such as an empty footnote part, do not count. Before conversion, Pages now builds a bounded read-only OPC inventory from [Content_Types].xml and every package/part relationship file. It resolves the unique root officeDocument relationship, validates internal targets and content-type mappings, leaves external relationships inert, and records non-main parts as opaque preservation candidates. This is package-structure validation, not a claim that those parts are editable. Pages also extracts a bounded, read-only WordprocessingML source model for paragraph/run formatting, style and numbering definitions, table structure, section settings, hyperlinks, revision markers and field instructions. The bounded import inspection also returns a schema-versioned structured loss report alongside the existing plain-language warnings. Each finding includes a stable code, severity, affected package part where known, feature category, preservation status, affected operations and a safe next action; external relationship targets are never included in the report. The model is stored beside the retained original DOCX in the private application data folder, associated with the source package SHA-256, and validated on read; it is not copied into browser local storage or uploaded. It remains a source snapshot, not the editor's current content or a claim that these structures are editable. The reader recognises both Transitional and Strict WordprocessingML namespaces. If a valid document uses Strict conformance or a non-standard main document part path, Pages builds a safe, simplified preview from the source model instead of assuming that the document is located at /word/document.xml. This fallback is not a full visual renderer: advanced drawing, layout, numbering, fields and revision display remain incomplete. Pages is also adding a deliberately narrow copy-on-write text transaction layer. Its first supported operation replaces text in existing plain Word runs only, requires the exact expected old run text, retains the original run formatting and patches only the resolved main document part. Every unrelated package part (including unknown XML, relationships, styles, numbering, headers/footers and binary media) remains unchanged at the uncompressed part-content level. Paragraphs containing hyperlinks, tracked revisions, fields, drawings, markers, tabs/breaks or other unsupported structures are rejected for this first edit operation. The copy-on-write transaction is now wired to a restricted DOCX export path for eligible simple paragraphs. At import, Pages binds stable source paragraph indexes; a separate layout fingerprint prevents a text-only export from ignoring page-setup changes; and the main process revalidates expected text against the retained package before applying the transaction. That path accepts only simple paragraphs with one direct, unformatted text run. For every other document, `src/docx-text-map.js` compares the words on the page with the retained document part, including words in tables, in lists and between formatted runs, and works out the words that were there before. `src/pages-docx-text.js` puts those back in a copy, and the text-only path is used only when that copy has the same fingerprint as the document that was opened. Structural edits, formatting changes, sections, words inside links and ambiguous changes remain outside this path and continue to use the cancel-first loss warning and explicit conversion fallback. This is a narrow safe text-edit capability, not full DOCX round-trip parity. For the usual Transitional package path, Mammoth is used for the HTML preview with embedded style maps disabled. The main process exposes the model only through a source-ID-validated read operation. External resources are never fetched. This report is a best-effort feature scan, not a full OOXML validator. After a validated DOCX is opened, Pages can retain a content-addressed copy of the original package in this device's private application data folder (up to 50 MB per file and 500 MB total). An unchanged document can then be exported by copying that verified original package, preserving all its source parts exactly. Pages checks the current document against the saved edit baseline before using this path. If the document has changed, the source copy is unavailable, or local retention could not be completed, DOCX export uses the current conversion writer and displays a cancel-first warning. Retained package copies stay local and are not uploaded or fetched from external services. A .bdesk project stores only the local package reference, not another copy of the original DOCX; when that project is moved to a Brightdesk installation without the retained source, Pages warns and falls back to conversion.

**Known boundaries:** This is not full Word feature parity. A long paragraph or table of contents is not split across pages; a Word file that is opened shows its tables without their colours and styles; recovery currently covers the active document only; local Read Aloud voice availability varies by operating system and installed voices. The style gallery is not a complete editable Styles manager. Footnotes, citations, bibliography, document comparison, Zotero, macros, collaboration and customer AI services are not included in this feature slice. DOCX conversion is not a guarantee of perfect round-trip fidelity. Track changes follows words only: new paragraphs, formatting, pictures and tables are not tracked, and text pasted while it is on arrives without formatting. Comments and tracked changes in a Word file are not read when it is opened.

## Mac install window and Linux software centres

The `.dmg` opens a window in the colours of the Brightdesk Pages icon. `scripts/make-mac-window.js` draws only the background, from `installer/mac-window/layout.js`; the icon in the window is the product's own. The window still needs to be looked at on a real Mac.

`installer/linux/org.brightdesk.pages.metainfo.xml` is what Linux software centres show about Brightdesk Pages. The `.deb` puts it in place. Screenshots and the release date are added when the first version is published.

## Desktop installers

Choose the installer for your computer:

| Computer | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) or archive (.zip) |
| Linux | x64 AppImage (.AppImage) or Debian package (.deb) |

Installers are published here after the release checks have passed and a release has been approved.

**Terms and first launch:** You agree to the Brightdesk Terms and Conditions once. On Windows and macOS the installer shows them, so the product opens straight away afterwards. On Linux `installer/install-linux.sh` shows them, so the product opens straight away afterwards too. A Linux package installed without that script shows them the first time the product opens. Accept continues; declining or closing the window exits the product.

### Brightdesk Pages on a Mac

The Mac installers are offered to customers once Apple has approved them and one has opened with no warning on a real Mac. Nobody is asked to change a security setting. macOS asks once for the microphone the first time you dictate. The last screen of the Mac installer appears in the language your Mac uses; any language Brightdesk Pages does not offer shows English.

## Updates

Brightdesk Pages can check for official Brightdesk updates when the update service is configured. It does not download or install an update automatically. Choose **Download update** and then **Install update** when you are ready. Linux Debian-package installations are updated through the operating system's package manager or by installing the latest official package. A check sends nothing about you, your work or your computer: `tests/update-privacy.test.js` checks this.

## Run from source

Use Node.js **26.15.1**. The exact-head support validation workflow uses the same version as its fallback when a checked-out source manifest does not declare an engine.

```sh
npm ci
npm start
```

To build and verify an installer on its native operating system:

```sh
npm run dist:desktop:mac
npm run verify:desktop:mac
```

Use `win` on Windows or `linux` on Linux instead of `mac`.

`scripts/build-app.js` starts electron-builder's own CLI with the running Node.js binary rather than `npx` through a shell, so installer builds on Windows also work from folders whose paths contain spaces or shell characters. `tests/build-app-invocation.test.js` covers this.

The installer builder uses `tar` 8.2.3, which fixes the high-severity `tar` notices of December 2026, including those published late in the month. `tar` is a build tool only and is not part of the installed app.

## Portfolio backup controller (maintainer operation)

The private [Brightdesk-Archives](https://github.com/conz20/Brightdesk-Archives) repository is the recovery destination for the 28 working Brightdesk repositories; it is excluded from its own source list. The primary mirror controller is maintained here and is designed to run once daily at 08:37 Australia/Sydney on a standard GitHub-hosted Ubuntu runner. It reads the one private working repository with the existing Brightdesk GitHub App using Contents: Read only. A separate SSH deploy key, attached only to Brightdesk-Archives, is used for Archive writes. The Pages workflow does not receive this key during pull-request validation. The other 27 working repositories are public and are cloned through GitHub's public read path. Brightdesk-Developer-Tools is included in that public source set; it remains internal engineering tooling and is not a customer product.

The branch-scoped `archives-private-pr-validation.yml` workflow runs the Brightdesk-Archives handoff PR regression suite on a standard public GitHub-hosted runner. It uses a short-lived GitHub App token restricted to Contents: Read on Brightdesk-Archives, checks out the explicitly pinned PR commit, and runs the Node.js and Python test suites. It is triggered only by an owner push to the named Pages handoff branch. It checks only whether the Archive deploy-key secret exists and whether its derived public fingerprint matches the approved key; it never prints or uses the private key, performs an SSH write, starts a mirror or publishes private test details in public logs. This is validation only, not backup evidence.

The mirror remains owner-gated. Before activation, the owner must add the deploy key's public half to Brightdesk-Archives with write access and save the matching private half as the Pages Actions secret `BRIGHTDESK_ARCHIVE_DEPLOY_KEY`. The existing `BRIGHTDESK_ARCHIVE_BACKUP_ENABLED` variable must also be deliberately enabled. On 21 December 2026 the owner made a new deploy key, installed it this way, and the three Archive workflows and their tests were changed to pin its fingerprint in place of the earlier key's. Each workflow still refuses to connect if the stored key does not match. Before mirroring, the backup checks that it can write to Archives by pushing a temporary commit with no files in it, then removes it. It does not push the checkout's own commit: that checkout is shallow, and GitHub refused it on the first live run. Pull-request checks of this workflow run in their own queue, one per pull request, so they can never push a scheduled or manual backup out of the queue. To go back to a save point, the owner runs **Brightdesk go back to a save point** from the Actions tab: with the default `list` it only shows the save points for the chosen repository; with a save-point ID it opens a pull request in that repository whose files exactly match the save point. Nothing changes until the owner merges that pull request, existing branches are never overwritten, and newer work stays in the history and in Brightdesk-Archives, so a restore can be undone. Writing uses a separate GitHub App, Brightdesk Restore Writer (Contents and Pull requests: Read and write, installed on the backed-up repositories), through the Pages variable `BRIGHTDESK_RESTORE_APP_CLIENT_ID` and secret `BRIGHTDESK_RESTORE_APP_PRIVATE_KEY`. The shared Brightdesk app used by the backup stays read-only. Choosing **All 28 repositories** runs the same restore for every backed-up repository and opens one pull request per repository; a repository that did not change has no save point of that exact name, so its newest save point on or before the chosen one is used, and a repository already matching it, or with no save point that early, is left alone. Brightdesk-Archives and anything outside Brightdesk, such as AI-Feature-Hider, can never be chosen. After the code, each backup also saves every backed-up repository's issues, pull requests, comments and review comments as JSON files in Brightdesk-Archives under `refs/brightdesk-records/<repository>/latest`, kept apart from the `refs/archive/` code refs so the recovery checks are unchanged; a change adds a new commit on top of the earlier records, unchanged records add nothing, nothing is force-pushed, and if any request fails nothing is saved. It uses a short-lived token from the shared read-only app with only Issues and Pull requests read access, and the public log shows counts only. Until the first run verifies all 28 repositories, exact refs and commit SHAs, Git objects, Git LFS payloads where present, Version History and the Archive manifest by read-back, no complete backup or restore is claimed. Passing code tests alone is not backup evidence. The pull-request check also runs the real backup script end to end against throwaway repositories, including a fresh runner's first backup, a second backup and a restore. The separate second-copy job refuses to run unless its destination repository is confirmed private. The backup itself also stops before reading any source unless Brightdesk-Archives is confirmed private. If a source reuses a deleted branch name as a folder (for example `work`, then `work/new`), the old stable ref is removed only when an earlier snapshot already holds the same name and commit.

## Project files

- `src/` — the Brightdesk Pages editor and supporting desktop code.
- `assets/icons/pages.svg` — original Brightdesk Pages application icon.
- `installer/icons/` — The Windows, macOS and Linux installers use the icon files in `installer/icons/`, made from `assets/icons/pages.svg`. Sizes up to 48 pixels use a simpler drawing, so the icon stays clear on a taskbar. The finished installers still need to be looked at on a real Windows, macOS and Linux computer. The small Brightdesk logo, `src/assets/brand/brightdesk-mark.svg`, matches the new Brightdesk Office Suite icon: the same four panels on a deep ink tile.
- `assets/previews/pages-workspace.svg` — vector drawing of the real window.
- `scripts/` — build and release verification tools.
- `tests/` — automated checks.

## Related project

[Brightdesk Office Suite](https://github.com/conz20/Brightdesk-suite) brings the approved Brightdesk products together in one desktop installation.


The automated dependency check runs on GitHub-hosted runners with read-only repository permissions. It verifies the committed package lock, installs the locked dependency tree and checks high-severity advisories; it does not rewrite or push dependency files.

`js-yaml`, which the installer builder and the check for updates use, is locked to the patched version 4.3.3 (GHSA-2xrw-5p2q-h55j).

## Private maintenance workflow

`.github/workflows/brightdesk-private-maintenance.yml` limits a manual run to one product inside the job's first gating step, because GitHub rejects a job-level condition that reads the build matrix. Before this, GitHub refused the whole workflow file and it reported a failure with no jobs on every push. `tests/brightdesk-private-runner.test.js` checks the condition stays valid.

The daily private checks now test every project, Brightdesk Suite included, from its `main` branch. Suite was previously tested from an old side branch still pinned to Node.js 24.22.2, so its daily check always failed at the Node.js 26.14.0 version gate. A manual run can still choose another branch with `project_ref`.

The workflows that sign in as the shared Brightdesk GitHub App now pass its Client ID as `client-id`, read from the Pages variable `BRIGHTDESK_APP_ID`. The token action has deprecated the older `app-id` input, so this keeps the sign-in working when that input is removed.

## Private Brightdesk-AI exact-head validation

The public Pages controller includes an owner-approved GitHub-hosted exact-head validator for private support repositories. The current support request now pins [Brightdesk-AI PR #39](https://github.com/conz20/Brightdesk-AI/pull/39) to its current head `e97bc201fba07250d88a49459af4c7ae7ba7025e` and base `3ce481efd01a37fc67b288074683ddd1318ce8c0`. It uses the existing App installation with Contents: read restricted to Brightdesk-AI, verifies the exact commit and base ancestry, and runs its Node.js, Rust and native tests on temporary GitHub-hosted Linux and macOS runners. Its source pins are Node.js 26.14.0 and Rust 1.101.0. Raw private logs are kept only on the temporary runner; no source artifacts are published. The AI regression check runs `node --test --test-reporter=tap` directly so failed test titles can be extracted. If the tests fail, up to 20 sanitised TAP test titles are printed as separate job-log lines and included in the step summary; assertion messages, stack traces, source contents and the raw log are never published. The broad portfolio audit is explicitly skipped because this single-repository check does not receive the separate broad read-only token.

**Owner gate:** editing the request file does not execute private code. The support matrix runs only after the owner approves and merges a Pages-main change whose commit title contains `[validate-support-policy-prs]`. This draft does not dispatch the workflow, modify permissions or change any backup configuration.

## Maintainer documentation

The [Brightdesk Pages maintainer operations guide](docs/MAINTAINER-OPERATIONS.md) records exact-head validation, source-pinned runtimes, dependency-free package handling and automatic native Windows toolchain setup.

The controller builds the Rust engine of a product with the step that product has: `native:build` in Brightdesk Suite, `rust:build` in Brightdesk Sheets and Brightdesk Database. On Linux it first installs the packages that the shared voice helper is compiled with. Before 23 December 2026 it asked every product for `native:build` and installed nothing, so these three failed before their tests ran.

The private-maintenance controller requires every private product manifest to declare exactly Node.js **26.15.1**, installs that value, and verifies that the active runtime matches before running tests or packaging. The daily private foundation checks accept any exact three-part `engines.node` value declared by the foundation project. The controller itself runs on Node.js 26.15.1.

The portfolio archive mirror is designed to cover **28 working repositories** (27 public and 1 private), excluding Brightdesk-Archives itself. This includes the [Brightdesk-Resource-Delivery repository](https://github.com/conz20/Brightdesk-Resource-Delivery), which provides shared secure resource downloading and installation infrastructure. The source-read token must have read access to the private source repository before an activated mirror can include them. Configuration and test coverage do not prove that a backup has run or completed.

The owner-only GitHub App access diagnostic runs from `main` and creates one short-lived, repository-scoped Contents: Read token for each of the 14 repositories that were private on 14 December 2026, plus separate Contents: Write tokens for Brightdesk-Archives and the private second-copy repository Brightdesk-Archives-Copy. Brightdesk-Release-Tools is now public, so it is no longer a write-probe destination. Each source is checked independently, so one missing repository does not prevent the other source and destination checks from running. The summary reports the number of readable sources and the outcome of both destination write probes without printing token values or private repository names. Temporary probe refs are removed after the checks. The diagnostic does not run the full mirror, populate Version History or restore a source repository. A successful diagnostic proves only the App's tested access paths at that time; it is not evidence of a portfolio backup or restore.


## Local image preview fallbacks

App Centre preview cards now use a shared Brightdesk placeholder when a local preview image cannot be loaded. The browser component, stylesheet and eight original SVG placeholder files are bundled locally under `src/vendor/brightdesk-design-system/`; they do not use a CDN, remote image service or runtime network request. The `UPSTREAM.json` file records the exact Design System source commit and file hashes. The fallback is for unavailable preview media and is not a verified product screenshot.

## Portfolio backup and Version History

Brightdesk Pages contains the GitHub-hosted controller for the Brightdesk portfolio archive. Its intended source scope is **28 working repositories** (27 public and 1 private), with the separate private Brightdesk-Archives repository as the destination. The complete portfolio count is **29 repositories** (27 public and 2 private). Brightdesk-Resource-Delivery is included as a supporting source; it is not an additional customer product. Brightdesk-Archives is never mirrored into itself.

The controller verifies copied Git refs by exact name and commit SHA, checks Git object integrity, and separately verifies Git LFS payloads when they are present. After those checks pass, the optional `BRIGHTDESK_ARCHIVE_VERSION_HISTORY_ENABLED` feature appends an idempotent snapshot event to the private Archive's Version History register on the dedicated `brightdesk-archive-state` branch. The write is limited to Brightdesk-Archives, preserves the Safe designation and verifies the complete stored register by reading it back. Archive `main` contains only the reviewed initial template; the state branch is the canonical operational register.

The optional second copy (`brightdesk-archive-self-recovery.yml`, off unless `BRIGHTDESK_ARCHIVE_SELF_RECOVERY_ENABLED` is `true`) uploads a Git bundle of Brightdesk-Archives as release assets to the private Brightdesk-Archives-Copy repository. It stops before reading the Archive unless that destination is confirmed private. Brightdesk-Release-Tools is now public and is no longer used for this copy.

**Owner setup and status:** the Pages mirror remains owner-gated until the approved Archive-only deploy key is installed on Brightdesk-Archives and its matching private key is saved as the Pages Actions secret `BRIGHTDESK_ARCHIVE_DEPLOY_KEY`. The source-read GitHub App remains Contents: Read only. The handoff to this controller finished on 10 December 2026 and `BRIGHTDESK_ARCHIVE_BACKUP_ENABLED` is on; as of 20 December 2026 every daily run stops safely because the deploy-key secret has not been added. Enable `BRIGHTDESK_ARCHIVE_VERSION_HISTORY_ENABLED` for that first deliberate full run so each verified repository snapshot is recorded in the canonical state-branch Version Register. The Version Register template on Archive `main` remains empty until the first verified snapshot event creates the state branch. A passing code test is not evidence that any repository has been backed up. Do not describe the first backup, Safe checkpoint or restore as complete until the corresponding live verification has succeeded.

The Pages Controller runs on standard GitHub-hosted runners; it does not require a MacBook, self-hosted runner, paid runner or external server.


## WordCraft reference plan

The [Microsoft Word parity matrix](docs/MICROSOFT_WORD_PARITY_MATRIX.md) tracks current Pages coverage, gaps and acceptance requirements. The [WordCraft reference and Pages implementation plan](docs/WORDCRAFT_PARITY_PLAN.md) records supporting workflows and product priorities. The [Brightdesk document-engine integration blueprint](docs/WORDCRAFT_BRIGHTDESK_INTEGRATION_PLAN.md) records the curated source scope, adapter architecture, licensing/security gates and staged verification plan. These documents are research and planning references, not a claim of complete Word feature parity.

The [offline speech engine evaluation](docs/PAGES_OFFLINE_SPEECH_ENGINE_EVALUATION.md) records the engine choice and what is still to be tested. Dictation has been checked on Linux only, with a recording played through a pretend microphone; real microphones, Windows, macOS and Australian accents are still to be tested. The microphone is blocked unless the person presses Dictate, and only for sound, from the trusted Pages window.

## Current desktop runtime

Brightdesk Pages uses Electron **45.8.3** (stable) with electron-builder **26.18.1**. The development runtime is Node.js **26.15.1 LTS**. Electron bundles Node.js **24.24.0** internally; that embedded runtime is separate from the development runtime. Customers do not need Node.js installed to use the desktop application. Word import previews use Mammoth **1.13.1**. Word export uses the docx library **9.18.0**. Brightdesk Voice is installed from its pinned Git revision over HTTPS, so a fresh install does not need GitHub SSH keys.

## Vendored document-engine source

A curated, isolated snapshot of reusable document-engine source and regression tests is preserved under `vendor/wordcraft-core/`. It includes document modelling/editing, geometry, font shaping and fallback, pagination/layout, DOCX and other format adapters, rendering, document-binary reading, and source-only engine, MCP and Zotero research modules. Reference fonts, English proofing resources, and German, Italian, Polish and Portuguese hyphenation patterns are retained with their applicable notices and licence files.

These are engineering source references, not part of the current Pages runtime. The `vendor/wordcraft-core/reference/` archive also preserves selected command-line automation, desktop/platform modules, web-host portability examples, maintenance/parity tooling, DOCX test-corpus guidance, architecture and format/layout/proofing/security/recovery/release documentation, upstream CI/packaging examples, and platform packaging/installer policy test scripts. These files are inert research material; copied workflow and packaging examples are not active GitHub Actions workflows or installer scripts. The original generic egui UI feature source is preserved separately under `vendor/wordcraft-core/reference/ui-egui/` (564 files: UI feature modules, regression tests and generic command icons). It is not built or wired into Pages; it is an interaction/feature reference for adapting appropriate ideas to the Electron UI. The upstream app shell, credits/about content, updater UI, launcher icon and Discord social icons are excluded. The existing Electron/Node application, Brightdesk UI, product identity and original assets remain unchanged. Upstream application shells, UI themes, branding, product logos/icons, screenshots, installer artwork, release resources and PDF conversion are excluded. MCP and Zotero modules are not built or connected to Pages. See `vendor/wordcraft-core/UPSTREAM.md`, `DEPENDENCIES.md`, `reference/REFERENCE_INDEX.md` and the [integration blueprint](docs/WORDCRAFT_BRIGHTDESK_INTEGRATION_PLAN.md) for exact source revisions, dependencies, boundaries and verification gates.


## Imported Microsoft source code

This repository preserves selected original source files from Microsoft's MIT-licensed Fluent UI Web Components library under `src/vendor/microsoft/fluentui-web-components/`. They are being held for engineering review and are not yet loaded by the Brightdesk runtime. Before use, the complete FAST and Fluent UI dependency set must be bundled locally, Brightdesk styling and accessibility reviewed, and product tests passed. See [the Microsoft source import map](docs/MICROSOFT_SOURCE_IMPORT_MAP.md).

For Pages, selected C# package classes from Microsoft's MIT-licensed Open XML SDK are also preserved under `src/vendor/microsoft/open-xml-sdk/` with the upstream `LICENSE` and `NOTICE`. These are not compiled or integrated into the Electron runtime; the full upstream SDK and its .NET dependencies are larger than the selected source files.

Brightdesk is an independent product; these source imports do not imply Microsoft affiliation.

## Project #4 activity notifications

This repository's GitHub Actions workflow can send a minimal activity notification to the Brightdesk Project #4 monitor in `Brightdesk-Assets`. It covers approved repository activity events, including issues, pull requests, reviews, checks, releases and completed workflows. The sender runs on GitHub-hosted runners with read-only `GITHUB_TOKEN` permissions and uses the separate `BRIGHTDESK_PROJECT4_DISPATCH_TOKEN` secret only to notify `Brightdesk-Assets`. Payloads contain the approved repository name and activity category, not issue or pull-request text, commit messages, file paths, check output, artifacts or customer content.

This is maintainer-only automation, not a customer-facing feature or runtime dependency. Delivery remains inactive until the owner configures the dispatch secret and verifies an end-to-end event.

## Brightdesk Suite launch registration

The standalone installer preserves the native application identifiers expected by Brightdesk Suite: macOS bundle ID: `org.brightdesk.pages`, Windows Start Menu shortcut `Programs/Brightdesk/Brightdesk Pages.lnk`, and Linux desktop entry `org.brightdesk.pages.desktop`. The installer configuration keeps these names aligned with the Suite's separate-app launcher. Native installation and open/close verification is still required on each operating system; configuration alone is not proof that an installer has been tested.

## Offline acceptance

`tests/offline-acceptance.e2e.test.js` opens the real Pages four times with the network turned off, using a new, empty profile. `tests/offline/network-recorder.js` blocks every connection the main process or any window tries to make, and writes each attempt down. It began as the same file used in Brightdesk Notes, and now also lets a product add phases of its own. The Pages-specific steps are in `tests/offline/product-steps.js` and `tests/offline/word-file-steps.js`. The test answers the system's own Open and Save windows, because it cannot click them. The test checks that:

- the first-start agreement, typing a new document and installing a bundled language pack all work without a connection;
- typing still saves while an update check fails, and the check can be tried again without restarting;
- after closing and reopening, all the words are still there and Find locates them;
- a Word document with a heading, bold words and a table opens, is changed, and is saved as Word, OpenDocument, Rich Text, LaTeX, Markdown, plain text and a Brightdesk project; the saved Word document and project open again looking the same;
- a damaged Word file is refused with a plain message, and the open document stays as it was;
- no request carries the document, and nothing tries to reach anywhere except the official update locations. In the current run, Pages made no network attempts at all.

It needs a display, so `npm test` skips it. To run it, use `BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline` on Windows or macOS, and put `xvfb-run -a` in front on Linux. To keep the evidence files, set `BRIGHTDESK_OFFLINE_REPORT` to a folder. `.github/workflows/offline-acceptance.yml` runs it on Windows, macOS and Linux for every change to Pages and keeps the evidence for 30 days. The bold check accepts the bold tag both as Windows and Linux write it and as macOS writes it, with a style of its own.

It runs Pages from source.

### Offline acceptance on the installed program

`scripts/verify-installed-acceptance.js` runs the cases of the Brightdesk offline-first test matrix on the program the installer puts in place. `scripts/verify-installer.js` calls it for every installed form (Windows installer, macOS disk image and package, Linux deb package and AppImage), and the installer workflow keeps a report of every case for 30 days (the `Brightdesk-Pages-offline-evidence-<platform>` files of each run). The internet is replaced by a stand-in that refuses requests, or later lets a secure connection begin and hangs up, and keeps the first bytes of each request. It checks:

- OF-003: a document is typed, one word is made bold and given the bundled Source Serif 4 font at 18 pt from the Home ribbon, and Save keeps that formatting; New puts it aside and opens a blank document; a second document is typed; Find counts its words; the first document opens again from Recent with its formatting, and the second stays in Recent;
- OF-003 close and reopen: after the window is closed and Pages is opened again, the document and its formatting are there;
- OF-002/OF-003 reopen: after a sudden stop, every saved word, the formatting and the second document are still there, and Find finds them;
- OF-004: a Word document named when Pages starts (the way "Open with" gives it a file) opens with its heading and bold words, Find finds it, and the open document goes to Recent. "OF-004 export file" then presses Export in the installed program, answers the system's Save window inside the program's main process (reached with `--inspect`, nothing in Pages changed for the test) and reads the Word file back from disk with a Word reader; if the main process cannot be reached, that case is recorded as **not run**. "OF-004 OpenDocument file and the Open window" then saves the document as OpenDocument text through File > Export and the Save window, unpacks the file to check its words, and opens the Word file again through File > Open > This computer and the system's Open window, checking its words on screen with Find. "OF-004 text formats" saves it as Rich Text, LaTeX, Markdown and plain text through the Save window too and reads each file back, and "OF-004 PDF" saves a PDF with the Save as PDF command and checks the whole file on disk, and "OF-004 project file" saves a Brightdesk project through the Save window and reads it back with Pages' own reader. Every export format is now written through the Save window here, and `npm run test:offline` checks them from the source code too;
- OF-005: with AutoSave off, words that were only in the recovery copy come back with "Recover copy" after a sudden stop, and a recovery copy stopped half way (the temporary file its writer leaves before renaming) is not offered. The open document itself lives in Chromium's local storage, whose journal cannot be stopped at a chosen byte from outside;
- OF-005 saving to a file: every Pages save and export to a file (Brightdesk, Word, OpenDocument, RTF, LaTeX, web page, text and PDF) writes a new file beside the old one, flushes it to the disk and only then gives it the old file's name. `tests/interrupted-save.test.js` stops a save when the file is opened, half way through writing, at the flush and at the rename, and checks each time that the last saved file is unchanged and no unfinished copy is left. Before this, a web page, CSV, text or PDF export wrote straight over the old file, and the other saves renamed a file that had not been flushed;
- OF-007 and OF-008: an optional font download and the update check fail cleanly offline while typing still saves; after reconnecting, nothing is repeated by itself and asking for new fonts works again without a restart. Pages offers no online language download, so that part is **not run**;
- OF-010: unique marker words in documents, titles, the Word file name and folders appear in no request, and only the update and Brightdesk-Fonts addresses are asked for;
- OF-011: bundled fonts, language packs, the grammar checker and the thesaurus work offline, and a language that is not provided gives only its own message. A wrong word is found and a correction offered, with the checker that comes with Pages. Dictation: the bundled speech model is started, given one second of generated sound and stopped, with no request; the test computers have no microphone, so speech recognition itself is **not verified**;
- OF-012: a document in the earlier storage format opens offline and is saved in the current one. A migration stopped half way is **not run**: the earlier format is read in memory and written by the next save.

`tests/installed-acceptance.test.js` proves the stand-in internet catches customer words in an address, a header or the start of a secure connection, and that the check reads bold, font and size from a saved document. The update check is not yet configured in these builds, so a real update feed failing has not been tested, and the offline-first status stays **In progress**.

The check ends the program at once, like a power cut, and waits until it has really ended. Windows can report an error when a part of the program has just closed by itself; that alone no longer fails the check. `tests/installed-check-clean-up.test.js` proves this, and that a program still running after 15 seconds does fail it.

## Local dependency folder

The `.gitignore` file keeps the locally installed `node_modules/` folder out of the repository, so dependency installs never show up as untracked changes.

## Document engine integration

Brightdesk Pages is establishing a versioned, Brightdesk-owned contract for the native document engine. The Rust adapter under `vendor/wordcraft-core/adapters/brightdesk-document-engine/` implements session-local document creation, structured model open/snapshot, guarded one-run text replacement in top-level paragraphs and nested table cells using validated paragraph paths, undo/redo, local font-backed layout, pagination and bounded PNG page previews through a JSON-lines process protocol. It imports the current Pages editor HTML through the curated `wordcraft-formats::html` importer into WordCraft's structured document model, and opens a retained original DOCX package through the pinned local WordCraft DOCX reader using SHA-256-verified, ordered chunks capped at 256 KiB (50 MiB maximum). Supported paragraph and table-cell text runs can be edited while preserving existing character formatting. A WordCraft session based on a retained DOCX can export a separate edited DOCX copy; it never overwrites the retained original Word package. The Pages-HTML preview can apply supported text changes back into Pages only after strict sanitization, source-version and DOM-structure checks. The retained-Word preview remains read-only. Pages also keeps a separate local WordCraft model cache tied to a local Pages document ID, current HTML and normalized page settings. Cache entries are checksummed, size-bounded and written atomically. Pages HTML, local recovery and the retained original DOCX package remain authoritative.

**Optional native layout preview:** The installed product can start the native sidecar from its own files. It is off in an unpackaged development build unless `BRIGHTDESK_DOCUMENT_ENGINE_ENABLED=1` is set. With it, Pages can render a temporary preview from current editor HTML or a read-only preview of the retained original DOCX. This is an initial local renderer comparison, not full Word layout fidelity. It does not enable cloud services, telemetry, customer-document uploads or PDF conversion.

### Page start-up check

The window stopped loading part-way because several page scripts declared the same names in one shared scope, and part of the Forms markup was missing. Each shared script now keeps its names to itself. `tests/page-startup.test.js` loads every page script from `src/index.html` together, the way the window does, and fails if one script stops another, if a script looks up an element the page lacks, or if the Forms markup is left unclosed. Focus mode no longer stops with an error.

### Spelling dictionaries and the network

On Windows and Linux, Electron's built-in spell checker used to download dictionaries from a Google server when the program opened. `src/spellcheck-network.js` stops that. Pages checks English itself instead, with Harper, the checker that already comes with Pages for grammar. It works the same on Windows, macOS and Linux and needs no internet. It knows Australian, British, Canadian, Indian and American spelling, and follows the English of the computer.

Wrong words are underlined in red, also in a document that was opened. A right click offers up to five corrections, with Cut, Copy and Paste. Corrections follow Track Changes. There is no "add to dictionary" yet, so a name that Pages does not know stays underlined. `tests/pages-spelling.e2e.test.js` checks this in the real program, with the offline checks.

Pages also has word lists for French, German, Spanish, Italian, Russian, Turkish, Dutch, Swedish, Greek, Persian, Hebrew, Romanian, Danish, Czech, Indonesian, Korean, Norwegian, Polish, Brazilian Portuguese, Slovak, Ukrainian and Vietnamese, for Windows and Linux. The checker marks those words while somebody types; words of an opened document are marked when their paragraph is edited. macOS, and Windows where it has the language, check other languages themselves. Linux does not.

The lists for French, Italian, Russian, Dutch, Swedish, Persian and Romanian are also the files Electron publishes. Those for German, Spanish, Turkish, Greek, Hebrew and Danish are made from the makers' own files with Chromium's converter, and so are those for Czech, Indonesian, Korean, Norwegian, Polish, Brazilian Portuguese, Slovak, Ukrainian and Vietnamese, from the packages of Ubuntu 24.04. `src/spelling/more-languages.json` has their SHA-256 and licences, `README-more-languages.txt` has the notes of their makers, and the source files are in Brightdesk-Localization. `src/more-spelling.js` puts a list where the checker looks when its language is chosen.

Arabic, Filipino, Finnish, Hungarian, Malay and Urdu are checked by `src/own-spelling.js` on Windows and Linux, because the built-in checker has no good list for them. It runs Hunspell, the engine LibreOffice and Firefox use, in a thread of its own on this computer. `src/own-spelling/` has the engine, the lists and their licences, and each file's SHA-256 is checked before use. With these, 37 of the 60 languages have spelling.

### Grammar in the installed program

The offline acceptance check on the installed program found that grammar checking did not work there: the grammar checker (harper.js) looked for its own file at an address with the space of "Brightdesk Pages" written as `%20`, and so never found it. `src/words-service.js` now reads that file from the real folder and hands it over; it stays on the computer. `tests/grammar-installed-folder.test.js` checks grammar from a folder named "Brightdesk Pages".

### Saved work after a sudden stop

`src/storage-durability.js` writes saved work to disk every second. Before this, work shown as saved could be lost if the program was forced to stop within a few seconds. Changes from the last second or so can still be lost.

### Intel Mac installer check

The macOS installer is universal: it runs on Apple-chip and Intel Macs. After the installer matrix, a GitHub-hosted Intel Mac (`macos-15-intel`) takes the same macOS installer, checks that its Rust document engine starts and lays out a document there, and installs it, uses it without internet, installs it again and uninstalls it. Each installer also gets a SHA-256 checksum: it is written and checked on the machine that built it, checked again on the Intel Mac, and checked once more before an approved release, which then attaches only the installers and one `SHA256SUMS.txt` file. Every run also checks the legal files and release settings with `npm run release:preflight` before any installer is built.

### Linux installer names

Linux builds are named `…-x86_64.AppImage` and `…-amd64.deb`. The installer check and the in-product download expected `x64`, which is never produced, so the check failed and the download address was wrong. Both now use the real names.

### Language files after an update

Pages used to refuse the language file on the computer when it differed from its own, which every update with new wording would have caused. `src/language-pack-store.js` now replaces that file with the copy inside the program. A changed file is never used.

The English wording says "products" instead of "apps", like the other Brightdesk products. Translations have not changed.

### Longer words in other languages

Words in the bottom bar keep their own space in a narrow window: the zoom slider gets shorter first. A tab name on two lines fits its tab, and the tabs sit closer together so the last one stays in view. `tests/pages-long-words.test.js` checks this.

### Readable style previews

The sample words in the document style previews on the Design tab are dark enough to read on every preview background. So is the "Start typing here…" hint on an empty page, on every page colour, in light and dark mode. `tests/readable-design-previews.test.js` checks both.

### Words in every language

The messages about saving, the keyboard shortcuts and dictation are shown in every menu language. They were written by an AI assistant and have not been checked by native speakers. `tests/shared-phrases.test.js` checks that no language lacks one. English (Singapore) has them too, with British spelling.

### Mac microphone permission

A signed Mac build blocks the microphone unless the installer declares it. `installer/entitlements.mac.plist` now does, so dictation and local voice conversion can ask for permission once the installers are signed. This has not been tested in a signed build, because signing credentials are not set up yet.

## Local voice conversion

Brightdesk Pages opens the shared Brightdesk Voice conversion manager from its own Electron shell. The manager imports compatible local VFRM model packages, records the user's licence and source-voice permission confirmations on this device, selects input/output devices, and starts or stops the native local conversion session. Dictation remains a separate speech-to-text feature.

The installer builds the pinned local RVC CPU host and matching oneDNN THREADPOOL runtime and packages them as native resources alongside the existing Pages document engine and speech model. No model weights or voice samples are bundled. Imported model assets have their own licences and consent requirements.

**Rollout status:** part of the current source, not yet in a released installer. Automated checks build the installers with the Voice engine inside on Windows x64, macOS universal and Linux x64. Converting a real voice with a licensed model, microphone and speakers has not been tested yet.

## README check

Every pull request that changes code, tests, settings or build files must also update this README (`.github/workflows/readme-freshness.yml`). Dependabot pull requests that only change dependency and workflow files (`package.json`, `package-lock.json`, `Cargo.toml`, `Cargo.lock` and `.github/workflows`) are let through, because Dependabot cannot edit this README; anything else added to them still needs a README update.

## The former Suite

Brightdesk Pages is a product of its own. The former Suite's welcome page, product list and product centre have been removed. If saved settings cannot be read, Pages still opens.

## While the window opens

Nothing is drawn until the Brightdesk Pages window has started. Before this, the page the window is built from showed for a moment each time the window opened.

## When the checks run

Every check runs on every change to Brightdesk Pages, on Windows, on macOS (Apple silicon and an Intel Mac) and on Linux: the tests, and the installers, which are built, installed and used offline, with their voice parts. The same checks also run once a day, early in the morning Sydney time, and in runs started by hand. A release builds and checks its own installers and their voice parts before anything is published. The owner asked for no check to be skipped, so a change can wait longer for GitHub's machines.

### macOS sudden-stop acceptance

The packaged-app offline acceptance helper places the typing cursor at the end of the actual Pages document editor, brings the window to the front and keeps page focus (a Mac test machine can start the program behind other windows, and Chromium then drops typed text), enters its marker text, then verifies the text is visible before checking that it is saved and survives an unexpected process stop/reopen. The named `fix/pages-macos-offline-recovery-acceptance-2026-12-31` pull request temporarily includes the macOS installer runner to verify this exact path on the installed app; ordinary pull requests retain the Windows/Linux matrix, and scheduled or manually started runs retain all three desktop platforms.

### Dependency security note

The build-time `js-yaml` dependency is locked to patched version `4.3.3` to address GHSA-2xrw-5p2q-h55j, as in the other nine Brightdesk apps. This is a dependency and lockfile security update only; it does not change the product, customer data formats or how Pages works.

The window check for a font chosen with nothing selected (`tests/pages-format-at-cursor.e2e.test.js`) waits up to 10 seconds for the font it types to appear in the list, and if it never does, says what the window showed, so a failure on a slower computer can be traced.

## Repository maintenance

Brightdesk Pages includes automated repository maintenance checks and supporting scripts. These run outside the Pages application and are not bundled into the desktop app, do not add customer-facing screens or features, and do not change the app's offline-first behaviour. Changes to internal maintenance tooling are validated separately from the Pages product. Some of these checks run on a daily or weekly schedule. If one fails or stops running, an issue is opened in this repository. Recovery from a backup can also be rehearsed on request, using a made-up item only.

Brightdesk Pages includes automated repository maintenance checks and supporting scripts. These run outside the Pages application and are not bundled into the desktop app, do not add customer-facing screens or features, and do not change the app's offline-first behaviour. Changes to internal maintenance tooling are validated separately from the Pages product. Some of these checks run on a daily or weekly schedule.

