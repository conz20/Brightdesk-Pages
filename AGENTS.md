# Brightdesk Pages contributor instructions

## Runtime
Use exactly Node.js **26.14.0 LTS**. Do not change the pinned runtime in package.json, .nvmrc, .node-version, .npmrc, the dev container or GitHub Actions without explicit project-owner approval.

## Product identity
The product in this repository is **Brightdesk Pages**. Use that exact name in customer-facing text, release titles and installer descriptions. Describe distribution only in terms of desktop installers.

Brightdesk is an independent product. Use original names, source code, interface design and artwork. Do not claim Microsoft affiliation or copy proprietary Microsoft code or assets.

## Related Brightdesk products
The wider Brightdesk Office Suite contains exactly these approved products: Pages, Sheets, Decks, Notes, Database, Forms, Lists, Planner, To Do and Workspace.

Do not add Outlook, OneDrive, Teams or any other unapproved product.

## Distribution
Prepare desktop installers for Windows, macOS and Linux. Keep installer names and release titles centred on Brightdesk Pages. Do not publish a GitHub Release unless the project owner explicitly selects the publish option.

## Release safety
Do not claim an installer is ready until its platform build, legal files, checksum verification and release tests have passed.

## Interface wording
Brightdesk-Localization holds the wording of every product. Add the words for new features here, in every file of `src/window-words/`; they reach Localization each day by themselves. Do not correct an existing translation here: correct it in Brightdesk-Localization, then run `npm run words:update` and the tests, and open a pull request.

## Offline-first and optional-online build requirement

This is a mandatory acceptance requirement for Brightdesk Pages, not an optional enhancement. Before changing startup, persistence, resource loading or network behaviour, read `docs/OFFLINE_FIRST_OPTIONAL_ONLINE_REQUIREMENTS.md` in full and follow it. The everyday workflows listed for Brightdesk Pages must work with networking disabled. The only approved product-runtime network purposes are official Brightdesk update checks and customer-directed acquisition of approved official language resources, and free fonts a customer chooses from the Brightdesk-Fonts catalogue. Keep customer content on the device, keep local data authoritative, and never introduce accounts, cloud sync, uploads, remote AI, telemetry, analytics or crash reporting. Connectivity loss may disable only the affected optional feature; it must not interrupt local work. Add and run the offline, connection-loss, reconnection and privacy/network-boundary tests in the local contract. Implement working behaviour rather than prototypes, and do not broaden this task into unrelated product changes.
