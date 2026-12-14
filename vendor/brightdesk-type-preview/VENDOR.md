# Brightdesk Type Preview vendor snapshot for Pages

This is an offline source snapshot of the Brightdesk-owned
[Brightdesk-Type-Preview](https://github.com/conz20/Brightdesk-Type-Preview)
system-font discovery contract and local native collectors.

## JavaScript contract source

Pinned to reviewed upstream commit
[`911557657bdfc10f034877851a0f90c1bab1c6e2`](https://github.com/conz20/Brightdesk-Type-Preview/commit/911557657bdfc10f034877851a0f90c1bab1c6e2).

| Vendored file | Upstream Git blob SHA-1 |
|---|---|
| `src/system-fonts.mjs` | `a6f8e7decbfa473fd4ec87f29a9061822a9efcf8` |
| `src/native-system-fonts.mjs` | `b6dcfb57ac5da022164cdd4eb1619320f678f30f` |
| `src/font-catalogue.mjs` | `f0c6d7ac42e07df7ae20bc291cd1d82ddb1dcf88` |

`src/index.mjs` exports only the metadata normalizer, local system-font adapters and catalogue combiner used by Pages.

## Native collector source

The pinned Type Preview adapter has one documented Pages-host adaptation: the helper execution timeout is 45 seconds on Windows (15 seconds on macOS/Linux) because the Windows hosted runner exceeded the original 15-second budget during full DirectWrite enumeration. Command arguments remain empty, execution remains shell-free and bounded, and the metadata contract is unchanged.

Pinned to reviewed Type Preview collector commit
[`82cdccb37a01a6be6eb066b74aafd912aa346432`](https://github.com/conz20/Brightdesk-Type-Preview/commit/82cdccb37a01a6be6eb066b74aafd912aa346432).

| Platform | Vendored file | Upstream Git blob SHA-1 |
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

The Pages native matrix builds each collector on its matching GitHub-hosted operating system and runs the live collection tests on Node.js 26.14.0. A workflow definition is not acceptance evidence; only a passing exact-head run is.

## Security, packaging and licensing

- Pages builds the helper for its target platform and stages it under `native/system-font-discovery`.
- Electron copies the executable to `resources/native/system-font-discovery` outside ASAR. The renderer cannot supply an executable path, platform or command.
- The main process only returns normalized operating-system family and face metadata. The adapter rejects output containing paths, URLs, checksums or unapproved fields.
- No Aptos, Microsoft or other font binaries are stored here. Aptos is selectable only when the local operating system actually reports the exact family.
- Missing helpers return `native-helper-not-packaged` safely without process execution.
- Do not silently refresh this snapshot. Select a reviewed Type Preview commit, record every source blob identity and rerun the Pages acceptance checks.
