# Brightdesk Fonts source intake for Pages

This directory contains unmodified, locally bundled font binaries from Brightdesk-Fonts: five Google Fonts families and the two ArtCraft-derived families Archivo and Geist Mono. It is separate from `vendor/wordcraft-core/`; do not describe these binaries as WordCraft assets.

## Pinned source

- Source repository: https://github.com/conz20/Brightdesk-Fonts
- ArtCraft upstream snapshot recorded by the source repository: `storytold/artcraft`, tag `artcraft-v0.41.1`, commit `07ebde1454d4bc99f0d9add90618fb4d871f6b1d`.
- Brightdesk-Fonts intake record: https://github.com/conz20/Brightdesk-Fonts/blob/main/docs/artcraft-font-intake-2026-12-14.md
- Brightdesk-Fonts seed catalogue: https://github.com/conz20/Brightdesk-Fonts/blob/main/catalogue/fonts.json

## Imported font files

| Family | File | SHA-256 | Original family metadata |
|---|---|---|---|
| Archivo | `assets/fonts/Archivo-Variable.ttf` | `0e094a7d3c7c4c25cf1310c4b30014f1dae9332220b1c2c88f4fa996f0b05053` | Archivo, PostScript `Archivo-SemiBold`; `wght` 100–900 (default 600), `wdth` 62–125 (default 100) |
| Geist Mono | `assets/fonts/GeistMono-Variable.ttf` | `d00e590b8eb3a59acc329b2d044fd143ae935090b7da33199ebee27cc7de8196` | Geist Mono, PostScript `GeistMono-Regular`; `wght` 100–900 (default 400) |

## Licence and use

The complete original SIL Open Font License 1.1 text for each family is retained in `licenses/OFL-Archivo.txt` and `licenses/OFL-GeistMono.txt`. Copyright and family names remain unchanged. Neither family declares an OFL Reserved Font Name in the source notice. The files are bundled with the Pages application, not sold separately, and are not installed system-wide.

The font files are copied byte-for-byte. No ArtCraft wordmark, logo, project branding, UI theme, icon or unrelated asset is included. The Pages font CSS points only to these local files; no CDN, URL, hosted font API or runtime fetch is used.


## Additional Google Fonts families

Brightdesk Pages adds five families from the official Google Fonts source at pinned revision `06bfe0d62a98375cb09c942fa18e68bd32cff057`: Roboto (normal/italic variable faces), Open Sans (normal/italic), IBM Plex Sans (normal/italic), Playfair Display (normal/italic) and Carter One (regular). The nine original file names are preserved in the flat `assets/fonts/` directory. Their byte lengths and SHA-256 checksums are asserted in `tests/pages-wordcraft-fonts.test.js`.

The five complete OFL 1.1 notices are `licenses/OFL-Roboto.txt`, `licenses/OFL-OpenSans.txt`, `licenses/OFL-IBMPlexSans.txt`, `licenses/OFL-PlayfairDisplay.txt` and `licenses/OFL-CarterOne.txt`. IBM Plex Sans, Playfair Display and Carter One retain the Reserved Font Name clauses from their original upstream notices. No font binary is modified or renamed.
