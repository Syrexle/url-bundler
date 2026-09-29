import { encodeBundle, decodeBundle, attachmentUrl, canGenerate, isUrl, MAX_FILE_SIZE, MAX_FILES } from './bundle.js';

const $ = id => document.getElementById(id);
const rows = [];
let wallet = null;
let busy = false;
let connecting = false;
const sizes = size => size < 1024 ? size + ' B' : size < 1048576 ? (size / 1024).toFixed(1) + ' KB' : (size / 1048576).toFixed(1) + ' MB';
const errorText = error => error?.code === 4001 || error?.cause?.code === 4001 ? 'Request declined in your wallet. You can retry.' : String(error?.shortMessage || error?.message || 'Upload failed. Please retry.').slice(0, 600);

function validate() {
  for (const row of rows) {
    row.label = row.el.querySelector('.row-label').value.trim();
    row.url = row.el.querySelector('.row-url').value.trim();
  }
  $('seal-btn').disabled = busy || !canGenerate(rows);
  $('result').classList.remove('show');
}
function setBusy(value) {
  busy = value;
  $('connect-wallet').disabled = value || connecting;
  $('review-approval').disabled = value || connecting;
  document.querySelectorAll('.upload-file,.retry-file,.remove-file,.row-remove,.choose-files').forEach(button => { button.disabled = value; });
  validate();
}
async function connect() {
  connecting = true;
  $('connect-wallet').disabled = true;
  $('wallet-status').textContent = 'Connecting to Filecoin mainnet…';
  try {
    const { connectWallet } = await import('./filecoin.js');
    wallet = await connectWallet();
    $('wallet-status').textContent = wallet.address.slice(0, 6) + '…' + wallet.address.slice(-4) + ' · Filecoin mainnet';
    $('connect-wallet').textContent = 'Reconnect wallet';
  } catch (error) {
    wallet = null;
    $('wallet-status').textContent = errorText(error);
  } finally {
    connecting = false;
    $('connect-wallet').disabled = busy;
  }
}
$('connect-wallet').addEventListener('click', connect);
let approvalWallet = null;
$('review-approval').addEventListener('click', async () => {
  if (busy || connecting) return;
  if (!wallet) await connect();
  if (!wallet) return;
  approvalWallet = wallet;
  $('approval-account').textContent = wallet.address;
  $('approval-operator').textContent = wallet.operator;
  $('approval-dialog').showModal();
});
$('cancel-approval').addEventListener('click', () => { approvalWallet = null; $('approval-dialog').close(); });
$('confirm-approval').addEventListener('click', async () => {
  const connection = approvalWallet;
  approvalWallet = null;
  $('approval-dialog').close();
  if (!connection || connection !== wallet || busy) {
    $('wallet-status').textContent = 'Wallet changed. Reconnect and review the approval again.';
    return;
  }
  setBusy(true);
  try {
    await connection.approveStorage(message => { $('wallet-status').textContent = message; });
    $('wallet-status').textContent = 'Storage-operator approval confirmed. Retry your file upload.';
  } catch (error) { $('wallet-status').textContent = errorText(error); }
  finally { setBusy(false); }
});
function walletChanged() {
  wallet = null;
  $('wallet-status').textContent = 'Wallet or network changed. Connect again before uploading.';
  $('connect-wallet').textContent = 'Connect Filecoin wallet';
}
window.ethereum?.on?.('accountsChanged', walletChanged);
window.ethereum?.on?.('chainChanged', walletChanged);
window.ethereum?.on?.('disconnect', walletChanged);

function renderFiles(row) {
  const list = row.el.querySelector('.file-list');
  list.replaceChildren();
  row.files.forEach(file => {
    const li = document.createElement('li');
    const name = document.createElement(file.status === 'done' ? 'a' : 'span');
    name.textContent = file.file.name + ' · ' + sizes(file.file.size);
    if (file.status === 'done') {
      name.href = attachmentUrl(file.attachment); name.target = '_blank'; name.rel = 'noopener noreferrer'; name.className = 'attachment-link';
    }
    li.append(name);
    const status = document.createElement('div');
    status.className = 'file-status' + (file.status === 'error' ? ' file-error' : '');
    status.textContent = file.message || 'Ready to upload';
    li.append(status);
    if (file.status === 'queued' || file.status === 'error') {
      const upload = document.createElement('button');
      upload.type = 'button'; upload.className = 'small-btn upload-file'; upload.textContent = file.status === 'error' ? 'Retry upload' : 'Upload to Filecoin'; upload.disabled = busy;
      upload.addEventListener('click', () => uploadFile(row, file));
      li.append(upload);
    }
    const remove = document.createElement('button');
    remove.type = 'button'; remove.className = 'small-btn remove-file'; remove.textContent = 'Remove'; remove.disabled = busy;
    remove.setAttribute('aria-label', 'Remove ' + file.file.name);
    remove.addEventListener('click', () => { row.files.splice(row.files.indexOf(file), 1); renderFiles(row); validate(); });
    li.append(remove); list.append(li);
  });
}
async function uploadFile(row, file) {
  if (busy || connecting) return;
  if (!isUrl(row.el.querySelector('.row-url').value.trim())) {
    $('editor-status').textContent = 'Add a valid transaction URL to this entry before uploading.'; return;
  }
  setBusy(true); file.status = 'uploading'; file.message = 'Connecting wallet…'; renderFiles(row);
  try {
    if (!wallet) {
      document.querySelector('.storage-panel').open = true;
      await connect();
      if (!wallet) throw new Error('Connect a Filecoin wallet, then retry the upload.');
    }
    const connection = wallet;
    file.attachment = await connection.upload(file.file, message => { file.message = message; renderFiles(row); });
    file.status = 'done'; file.message = 'Stored on Filecoin · IPFS retrieval may take a moment to become available';
  } catch (error) { file.status = 'error'; file.message = errorText(error); }
  finally { renderFiles(row); setBusy(false); }
}
function makeRow(label = '', url = '') {
  const row = { label, url, files: [], el: document.createElement('div') };
  row.el.className = 'row';
  row.el.innerHTML = '<span class="row-num"></span><div class="row-fields"><input type="text" class="row-label" aria-label="Entry label" placeholder="label (optional) — e.g. AERO/USDC swap"><input type="url" class="row-url" aria-label="Transaction URL" placeholder="https://basescan.org/tx/0x..."><div class="attachments"><button type="button" class="small-btn choose-files">+ Attach files</button><input type="file" class="file-input" multiple hidden><ul class="file-list" aria-live="polite"></ul></div></div><button type="button" class="row-remove" title="Remove line" aria-label="Remove line">&times;</button>';
  row.el.querySelector('.row-label').value = label;
  row.el.querySelector('.row-url').value = url;
  row.el.querySelectorAll('input:not([type=file])').forEach(input => input.addEventListener('input', validate));
  row.el.querySelector('.choose-files').addEventListener('click', () => {
    document.querySelector('.storage-panel').open = true;
    row.el.querySelector('.file-input').click();
  });
  row.el.querySelector('.file-input').addEventListener('change', event => {
    const selected = [...event.target.files]; event.target.value = '';
    if (busy) return;
    if (selected.length + row.files.length > MAX_FILES) { $('editor-status').textContent = 'Each entry can contain up to 5 files.'; return; }
    if (selected.some(file => file.size > MAX_FILE_SIZE || file.name.length > 255)) { $('editor-status').textContent = 'Choose files up to 25 MB with names under 256 characters.'; return; }
    $('editor-status').textContent = '';
    row.files.push(...selected.map(file => ({ file, status: 'queued' })));
    renderFiles(row); validate();
  });
  row.el.querySelector('.row-remove').addEventListener('click', () => {
    if (busy) return;
    rows.splice(rows.indexOf(row), 1); row.el.remove(); renumber(); validate();
  });
  rows.push(row); $('rows').append(row.el); renumber(); setBusy(busy);
  return row;
}
function renumber() {
  rows.forEach((row, index) => { const chip = row.el.querySelector('.row-num'); chip.textContent = index + 1; chip.className = 'row-num c' + index % 4; });
}
$('add-row').addEventListener('click', () => { if(rows.length < 200) makeRow(); });
$('bundle-title').addEventListener('input', validate);
$('paste-toggle').addEventListener('click', () => { $('paste-block').hidden = !$('paste-block').hidden; });
$('import-urls').addEventListener('click', () => {
  const urls = $('paste-area').value.split(/\s+/).filter(Boolean);
  if (!urls.length || urls.some(url => !isUrl(url))) { $('editor-status').textContent = 'Paste valid HTTP or HTTPS URLs, one per line.'; return; }
  if (urls.length + rows.length > 200) { $('editor-status').textContent = 'A bundle supports up to 200 entries.'; return; }
  urls.forEach(url => makeRow('', url)); $('paste-area').value = ''; $('paste-block').hidden = true; $('editor-status').textContent = 'URLs added. Existing entries and attachments were kept.';
});
$('seal-btn').addEventListener('click', () => {
  validate(); if ($('seal-btn').disabled) return;
  const items = rows.filter(row => row.url).map(row => row.files.length ? [row.label,row.url,row.files.map(file => file.attachment)] : [row.label,row.url]);
  try {
    $('result-link').value = location.origin + location.pathname + '#' + encodeBundle({t:$('bundle-title').value.trim(),i:items});
    $('result').classList.add('show'); $('copy-btn').textContent = 'Copy';
    $('editor-status').textContent = '';
  } catch(error) { $('editor-status').textContent = errorText(error); }
});
$('copy-btn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('result-link').value); $('copy-btn').textContent = 'Copied'; }
  catch { $('result-link').select(); $('editor-status').textContent = 'Copy the selected link with your keyboard.'; }
});
function renderView() {
  if (!location.hash) { $('create-view').hidden = false; $('view-view').hidden = true; return; }
  let data;
  try { data = decodeBundle(location.hash.slice(1)); }
  catch { $('create-view').hidden = false; $('view-view').hidden = true; $('editor-status').textContent = 'This bundle link is invalid or incomplete.'; return; }
  $('create-view').hidden = true; $('view-view').hidden = false;
  $('view-title').textContent = data.t || 'Bundled transactions';
  const count = data.i.reduce((sum,entry) => sum + (entry[2]?.length || 0),0);
  $('view-lede').textContent = 'Everything logged under this row.' + (count ? ' Attachments are public files stored on Filecoin and retrieved through IPFS.' : '');
  $('entry-count').textContent = data.i.length + ' links' + (count ? ' · ' + count + ' files' : '');
  $('entries').replaceChildren();
  data.i.forEach(([label,url,files = []],index) => {
    const group = document.createElement('div'); group.className = 'entry-group';
    const link = document.createElement('a'); link.className = 'entry'; link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    const chip = document.createElement('span'); chip.className = 'entry-num c' + index % 4; chip.textContent = index + 1;
    const text = document.createElement('span'); text.className = 'entry-text';
    const title = document.createElement('span'); title.className = 'entry-label'; title.textContent = label || new URL(url).hostname;
    const subtitle = document.createElement('span'); subtitle.className = 'entry-url'; subtitle.textContent = url;
    text.append(title,document.createElement('br'),subtitle);
    const go = document.createElement('span'); go.className = 'entry-go'; go.textContent = 'open →';
    link.append(chip,text,go); group.append(link);
    if (files.length) {
      const attachments = document.createElement('div'); attachments.className = 'entry-attachments';
      files.forEach(file => {
        const a = document.createElement('a'); a.className = 'attachment-link'; a.href = attachmentUrl(file); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = file.name + ' · ' + sizes(file.size) + ' ↗'; attachments.append(a);
      });
      group.append(attachments);
    }
    $('entries').append(group);
  });
  $('open-all-btn').onclick = () => data.i.forEach((entry,index) => setTimeout(() => window.open(entry[1],'_blank','noopener,noreferrer'),index*120));
}
$('new-bundle-link').addEventListener('click', event => { event.preventDefault(); history.pushState('',document.title,location.pathname); renderView(); });
window.addEventListener('hashchange',renderView);
window.addEventListener('popstate',renderView);
makeRow(); makeRow(); makeRow(); renderView();
