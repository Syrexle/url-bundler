# Ledger Line

Bundle transaction links and optional file attachments into one shareable URL.

Live deployment: https://url-bundler.vercel.app (local changes require a new deployment).

## Attach files

1. Enter a transaction URL and optional label. Select **Attach files** on that entry.
2. Connect an Ethereum-compatible browser wallet (for example, MetaMask) and switch to Filecoin mainnet when prompted.
3. Set up your own storage funding and service permissions in the [Filecoin Pay console](https://pay.filecoin.cloud/console). Keep FIL in your wallet for gas and USDFC in your Filecoin Pay account. The app checks funding before uploading and reports deposit shortfalls separately from operator permissions. It never automatically deposits tokens. If approval is missing, choose **Review storage approval**, inspect the operator and permission scope, then choose **Approve operator in wallet**. This explicit action grants the SDK-required maximum USDFC rate and lockup allowances within Filecoin Pay, with the network default lockup period; it can affect current and future deposited funds. Canceling the review sends no transaction.
4. Click **Upload to Filecoin** for each file and approve the wallet's signing requests. Each file is encoded as UnixFS in a CAR and stored with two provider copies through Synapse. Dataset metadata enables IPFS indexing, and piece metadata records the IPFS root CID.
5. Generate and copy the bundle link once all files finish uploading. Recipients open each attachment beneath its transaction without connecting a wallet.

Each entry supports five files of up to 25 MB each. Failed uploads remain available to retry or remove. Files are processed sequentially to avoid overlapping wallet prompts. Use **import a list** to add URLs without replacing existing entries or attachments.

Files are public and unencrypted. Storage has ongoing costs; availability depends on continued funding and provider service. IPFS indexing and gateway retrieval can lag behind storage confirmation. Removing a file from a draft does not unpin it or stop billing. Manage stored data through the Filecoin console. Partial failures may leave a stored copy, so check the console before retrying.

The bundle is immutable: regenerate its URL after changes. Filenames, sizes, and CIDs are encoded in the URL fragment, not file bytes or wallet credentials. Existing two-field bundle entries remain supported. The app has no database; drafts are lost when reloading. Very large bundles produce long URLs that some messaging or spreadsheet software may truncate.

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

Browser tests use installed Google Chrome on macOS, otherwise Playwright Chromium (`npx playwright install chromium`). They mock the external wallet/upload boundary, exercise the editor and shared view, and separately check that the real wallet module loads. Unit tests cover legacy URLs, attachment validation, storage preflight and incomplete uploads. Tests do not spend funds or perform mainnet uploads.

The Filecoin SDK is loaded only when connecting a wallet; recipients and link-only users load the small core bundle.

- `index.html`: layout and styles.
- `src/app.js`: entry editor, attachment state and shared bundle view.
- `src/bundle.js`: payload validation, serialization and IPFS gateway URLs.
- `src/filecoin.js`: browser wallet and Filecoin/IPFS integration.
- `src/upload.js`: funding preflight and storage upload flow.

## Deployment

`vercel.json` sets `npm ci --ignore-scripts`, `npm run build`, and the `dist` output directory. No server credentials are required: uploaders use their own wallets. Deploy from this project with `vercel deploy --prod` when ready to update the live site.

Integration references: [Synapse SDK](https://docs.filecoin.cloud/getting-started/), [Filecoin Pin](https://github.com/filecoin-project/filecoin-pin).
