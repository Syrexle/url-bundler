# Embedded notes and files

Replace wallet-funded Filecoin uploads with locally encoded attachments. Preserve legacy links and IPFS references. Keep the vanilla editor and Vite build.

- Add a fourth entry field for notes, and support mutually exclusive attachment data, shared URL or legacy CID.
- Bound embedded files to 8 KiB, notes to 4,000 characters, attachments to five per entry, and generated URLs to 32,000 characters. Warn above 2,000 characters without promising compatibility.
- Read files locally and use opaque Blob downloads to preserve bytes without rendering active content.
- Show exact final link length. Block pending/failed reads, orphan notes/files, malformed payloads and oversized output. Keep attachments when importing URLs.
- Remove wallet UI, Filecoin code and unused dependencies. Preserve CID validation for old references.
- Verify byte-for-byte download in a fresh browser context, notes, failure paths, limits, legacy compatibility and mobile layout. Rebuild the local preview and update documentation.

User accepted this direction after discussing URL size limitations and the removal of storage fees. No external storage mutations are part of this change.

Completed: 10 unit tests and 9 browser tests passed. Production build and a separate production preview check passed without JavaScript errors. Binary download matched the source bytes in a fresh context. Removed 379 unused packages; dependency audit reports zero known vulnerabilities. This implementation supersedes the earlier Filecoin upload plan.
