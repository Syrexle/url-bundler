# Filecoin attachments implementation plan

Goal: Attach files to individual transaction entries, upload using the uploader's wallet, and share retrievable IPFS references in the bundle URL.
Architecture: Keep the existing vanilla HTML/CSS UI. Extract its script as a Vite entry; lazy-load a Filecoin adapter. Encode optional attachment metadata as a third entry field, preserving legacy two-field entries. Never embed credentials or wallet secrets in links. Filecoin mainnet only; user funds their own account in the Filecoin console and approves upload operations through their browser wallet.

- [x] Add exact package versions and lockfile for Vite, Filecoin Pin, Synapse, viem and CID validation.
- [x] Test legacy payloads, attachment round trips, malformed CID/URL rejection, and pending/failed upload handling before implementation.
- [x] Implement bundle validation and Filecoin CAR upload adapter; ensure IPFS indexing metadata and complete storage results.
- [x] Add wallet connection, per-entry file selection, upload progress/retry/removal, and recipient attachment links. Preserve attachments when importing pasted URLs.
- [x] Verify tests and production build, then exercise create/share/view and failure paths in a browser with mocked wallet/storage boundaries. Do not spend funds in tests.
- [x] Document wallet funding, public file visibility, ongoing storage costs, immutable bundle URLs, size limits and deployment build settings.

Verification: 9 unit tests and 8 browser tests passed. Production build and production browser smoke test passed. Real browser-compatible CAR encoding produced an IPFS CID. npm audit reports zero vulnerabilities. Mainnet uploads were not executed; they require a funded user wallet.
