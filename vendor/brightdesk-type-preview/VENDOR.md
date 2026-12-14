# Brightdesk Type Preview vendor snapshot

This is a source-only, offline snapshot of Brightdesk's
[Brightdesk-Type-Preview](https://github.com/conz20/Brightdesk-Type-Preview)
repository. It is not a registry dependency and no runtime network fetch is performed.

## JavaScript contract

The trusted system-font metadata normalizer and native helper adapters are pinned to Brightdesk-Type-Preview source commit
[`911557657bdfc10f034877851a0f90c1bab1c6e2`](https://github.com/conz20/Brightdesk-Type-Preview/commit/911557657bdfc10f034877851a0f90c1bab1c6e2).

| Vendored source file | Upstream Git blob SHA-1 |
|---|---|
| `src/system-fonts.mjs` | `a6f8e7decbfa473fd4ec87f29a9061822a9efcf8` |
| `src/native-system-fonts.mjs` | `205f190045956e16c328813ee96565a89ca7f153` |

The local `src/index.mjs` is a Pages-owned entry point that exports only the normalizer and platform adapters required by this application; it is not copied as an upstream source file.

## Native collector sources

The Linux Fontconfig, macOS Core Text and Windows DirectWrite sources are pinned to reviewed Type Preview commit
[`82cdccb37a01a6be6eb066b74aafd912aa346432`](https://github.com/conz20/Brightdesk-Type-Preview/commit/82cdccb37a01a6be6eb066b74aafd912aa346432).

| Platform | Source file | Upstream Git blob SHA-1 |
|---|---|---|
| Linux Fontconfig | `native/linux-font-discovery/Makefile` | `26d61c9b55b62e385a068a4caab3679102a8e27e` |
| Linux Fontconfig | `native/linux-font-discovery/README.md` | `2e93e9ed234ec47f047af7da5daa77fe5e17dfa3` |
| Linux Fontconfig | `native/linux-font-discovery/src/main.c` | `92751bb36c406d2baa407c4f087a9e57a19c4ea8` |
| Linux Fontconfig | `native/linux-font-discovery/test/collector.test.mjs` | `dea9b95300c9aed412b4cb83dccaa09db70eb082` |
| macOS Core Text | `native/macos-font-discovery/Package.swift` | `b62c72b7ce42c5519d2a5fd4f53252ad1cd9535f` |
| macOS Core Text | `native/macos-font-discovery/README.md` | `20640200930243afa945cd976810577a39bc8b01` |
| macOS Core Text | `native/macos-font-discovery/Sources/BrightdeskFontDiscovery/main.swift` | `fa5837cb43fe5bed669c0a7263d35b880893d46a` |
| macOS Core Text | `native/macos-font-discovery/Sources/BrightdeskFontDiscoveryCore/FontDiscovery.swift` | `a868ebe4d0caf8f6afb36711940c8d4273080c7b` |
| macOS Core Text | `native/macos-font-discovery/test/collector.test.mjs` | `99c21665d30ad4d8799f815337ec2f7134701462` |
| Windows DirectWrite | `native/windows-font-discovery/CMakeLists.txt` | `4d2485e6d7f011c7621f11f789416eda68cf892e` |
| Windows DirectWrite | `native/windows-font-discovery/README.md` | `9dda6d793be5a2f028448b0ed7e2fd875705f85e` |
| Windows DirectWrite | `native/windows-font-discovery/src/main.cpp` | `056fc735b548edd046416b59eb74b8338d324e40` |
| Windows DirectWrite | `native/windows-font-discovery/test/collector.test.mjs` | `1e6d1304e6da1a3705a94164688032b85ae7ed2b` |

## Safety and packaging

- No Aptos, Microsoft or other font binaries are included in this vendor snapshot.
- Operating-system font records contain family and face metadata only, never local file paths, hashes or remote URLs.
- `scripts/build-system-font-discovery.js` compiles the platform helper and stages it beneath `native/system-font-discovery`.
- Electron Builder copies the helper to the app's external Resources directory, outside ASAR. The pinned JavaScript adapter is packaged with the app.
- The macOS helper is built for both `arm64` and `x86_64`, then combined and checked with `lipo`.
- Refresh this snapshot only from an explicitly reviewed upstream commit, update every Git blob ID and run the full three-platform collector checks.
