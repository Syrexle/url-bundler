# Ledger Line

Bundle transaction links, notes and tiny files into one shareable URL. Embedded content stays in the URL fragment: no wallet, upload service, account or storage payment is required.

Live deployment: https://url-bundler.vercel.app (local changes require a new deployment).

## Create and share

1. Enter a transaction URL and optional label for each entry.
2. Add an optional note, choose **Embed small files**, or expand **Link a larger file** to add an existing shared-file URL.
3. Check the live link-length indicator and click **Generate bundle link**.
4. Copy the whole link, including everything after `#`. Recipients can read notes and download embedded files directly from that link.

Files are read locally. Embedded bytes are never uploaded to a storage service. Anyone with the complete link can read the embedded content; the link is not encrypted. External file links retain the access requirements of their original host.

## Limits

- Up to 200 transaction entries, each with five attachments and a 4,000-character note.
- Embedded files: 8 KiB (8,192 bytes) each.
- Generated URLs: at most 32,000 characters, including the site address.
- Warning above 2,000 characters: some apps, spreadsheets and messaging services truncate long URLs. The hard limit is an app policy, not a guarantee that a destination accepts the link. Test sharing with the tool you actually use.

The current JSON format puts Base64 file bytes inside a Base64URL bundle, so file data has about 78% encoding overhead before filenames and other metadata. The live meter measures the exact resulting URL length. Prefer notes for short text and existing shared-file URLs for PDFs, photos or larger documents.

Embedded downloads use an opaque binary Blob and a download filename. The app does not render or execute HTML, SVG or other attachment content. Downloads preserve the original bytes. Invalid Base64, mismatched lengths, unsafe URL schemes and oversized embedded files are rejected.

The bundle is immutable: regenerate its URL after changes. Drafts are not persisted across reloads. Importing more transaction URLs preserves the draft's existing notes and attachments.

## Existing bundles

Original transaction-only URLs and the earlier Filecoin/IPFS attachment format still open. IPFS attachments use their existing gateway links; no new Filecoin uploads are offered.

Removing the Filecoin integration does not withdraw previous Filecoin Pay deposits, revoke operator permissions, or terminate existing storage agreements. Those remain under the wallet owner's control in the [Filecoin Pay console](https://pay.filecoin.cloud/console).

## Development

Node.js 22.12+ and npm are required.

```bash
npm ci --ignore-scripts
npm run dev
npm test
npm run test:browser
npm run build
npm run preview
```

Browser tests use installed Google Chrome on macOS, otherwise Playwright Chromium (`npx playwright install chromium`). Tests check binary downloads in a fresh browser session, notes, local reads, oversized files/links, legacy compatibility, shared links, malformed input and mobile layout.

- `index.html`: layout and styles.
- `src/app.js`: entry editor, local attachment state, downloads and shared view.
- `src/bundle.js`: validation, local file encoding, link size and bundle serialization.

## Deployment

`vercel.json` configures `npm ci --ignore-scripts`, `npm run build` and the `dist` output directory. No secrets or backend are required. Run `vercel deploy --prod` from this project when ready to update the live site. Links generated in the local preview point to localhost and cannot be shared with other devices until the app is deployed.
