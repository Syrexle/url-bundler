import { encodeBundle, decodeBundle, attachmentUrl, embeddedBytes, embedFile, bundleLinkLength, canGenerate, isUrl, MAX_FILE_SIZE, MAX_FILES, MAX_NOTE_LENGTH, MAX_LINK_LENGTH, LINK_WARNING_LENGTH } from './bundle.js';

const $ = id => document.getElementById(id);
const rows = [];
const base = location.origin + location.pathname;
const sizes = size => size < 1024 ? size + ' B' : (size / 1024).toFixed(1) + ' KB';
const errorText = error => String(error?.message || 'Could not read this file. Remove it and try again.').slice(0, 600);

function currentPayload() {
  return {
    t: $('bundle-title').value.trim(),
    i: rows.filter(row => row.url).map(row => {
      const files = row.files.filter(file => file.status === 'done').map(file => file.attachment);
      if (row.note) return [row.label, row.url, files, row.note];
      return files.length ? [row.label, row.url, files] : [row.label, row.url];
    }),
  };
}
function validate() {
  for (const row of rows) {
    row.label = row.el.querySelector('.row-label').value.trim();
    row.url = row.el.querySelector('.row-url').value.trim();
    row.note = row.el.querySelector('.row-note').value;
  }
  $('result').classList.remove('show');
  $('seal-btn').disabled = true;
  const meter = $('link-size');
  meter.className = 'link-size';
  if (rows.some(row => row.files.some(file => file.status === 'reading'))) {
    meter.textContent = 'Reading files locally…'; return;
  }
  if (!canGenerate(rows)) {
    meter.textContent = 'Add a valid transaction URL to each entry with a note or attachment. Remove any files that could not be read.';
    if (!rows.some(row => row.url || row.note || row.files.length)) meter.textContent = 'Link length will appear here as you add entries.';
    return;
  }
  try {
    const length = bundleLinkLength(currentPayload(), base);
    meter.textContent = length.toLocaleString() + ' / 32,000 characters';
    if (length > MAX_LINK_LENGTH) {
      meter.classList.add('file-error');
      meter.textContent += ' — Too long. Remove a file, shorten notes, or use a shared-file link.';
      return;
    }
    if (length > LINK_WARNING_LENGTH) {
      meter.classList.add('link-warning');
      meter.textContent += ' — Long link: some apps or spreadsheets may truncate it. Test it in your sharing destination.';
    } else {
      meter.textContent += ' — Shorter links are easier to share; destination limits still vary.';
    }
    $('seal-btn').disabled = false;
  } catch (error) { meter.textContent = errorText(error); meter.classList.add('file-error'); }
}
function downloadButton(file) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'small-btn attachment-download';
  button.textContent = 'Download ' + file.name + ' · ' + sizes(file.size);
  button.addEventListener('click', () => {
    // Always download as opaque bytes: do not render HTML/SVG or execute file content.
    const url = URL.createObjectURL(new Blob([embeddedBytes(file)], {type:'application/octet-stream'}));
    const a = document.createElement('a');
    a.href = url; a.download = file.name.replace(/[/\\\u0000-\u001f]/g, '_');
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
  return button;
}
function attachmentLink(file) {
  const link = document.createElement('a');
  link.href = attachmentUrl(file); link.target = '_blank'; link.rel = 'noopener noreferrer';
  link.className = 'attachment-link';
  link.textContent = file.name + (file.cid ? ' · IPFS' : ' · shared link') + ' ↗';
  return link;
}
function renderFiles(row) {
  const list = row.el.querySelector('.file-list');
  list.replaceChildren();
  row.files.forEach(file => {
    const li = document.createElement('li');
    if (file.status === 'done') {
      li.append(file.attachment.data !== undefined ? downloadButton(file.attachment) : attachmentLink(file.attachment));
    } else {
      const name = document.createElement('span'); name.textContent = file.name; li.append(name);
    }
    const status = document.createElement('div');
    status.className = 'file-status' + (file.status === 'error' ? ' file-error' : '');
    status.textContent = file.message;
    li.append(status);
    const remove = document.createElement('button');
    remove.type = 'button'; remove.className = 'small-btn remove-file'; remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + file.name);
    remove.addEventListener('click', () => { row.files.splice(row.files.indexOf(file), 1); renderFiles(row); validate(); });
    li.append(remove); list.append(li);
  });
}
async function readFiles(row, selected) {
  if (selected.length + row.files.length > MAX_FILES) { $('editor-status').textContent = 'Each entry can contain up to 5 attachments.'; return; }
  if (selected.some(file => file.size > MAX_FILE_SIZE || file.name.length > 255)) {
    $('editor-status').textContent = 'Embedded files must be 8 KB or smaller, with names under 256 characters. Use a shared-file link for larger files.'; return;
  }
  $('editor-status').textContent = '';
  const pending = selected.map(file => ({name:file.name,status:'reading',message:'Reading locally…'}));
  row.files.push(...pending); renderFiles(row); validate();
  await Promise.all(pending.map(async (item, index) => {
    try {
      item.attachment = await embedFile(selected[index]);
      item.status = 'done'; item.message = 'Embedded in the link · no upload';
    } catch(error) { item.status = 'error'; item.message = errorText(error); }
    if (rows.includes(row)) { renderFiles(row); validate(); }
  }));
}
function makeRow(label = '', url = '') {
  const row = {label, url, note:'', files:[], el:document.createElement('div')};
  row.el.className = 'row';
  row.el.innerHTML = '<span class="row-num"></span><div class="row-fields"><input type="text" class="row-label" aria-label="Entry label" placeholder="label (optional) — e.g. AERO/USDC swap"><input type="url" class="row-url" aria-label="Transaction URL" placeholder="https://basescan.org/tx/0x..."><textarea class="row-note" aria-label="Entry note" rows="2" placeholder="Add a note (optional)"></textarea><div class="attachments"><button type="button" class="small-btn choose-files">+ Embed small files</button><input type="file" class="file-input" multiple hidden><details class="shared-file"><summary>Link a larger file</summary><input type="text" class="shared-label" aria-label="File link label" placeholder="File label (optional)" maxlength="255"><input type="url" class="shared-url" aria-label="Shared file URL" placeholder="https://…"><button type="button" class="small-btn add-file-link">Add file link</button></details><ul class="file-list" aria-live="polite"></ul></div></div><button type="button" class="row-remove" title="Remove line" aria-label="Remove line">&times;</button>';
  row.el.querySelector('.row-label').value = label;
  row.el.querySelector('.row-url').value = url;
  row.el.querySelector('.row-note').maxLength = MAX_NOTE_LENGTH;
  row.el.querySelectorAll('.row-label,.row-url,.row-note').forEach(input => input.addEventListener('input', validate));
  row.el.querySelector('.choose-files').addEventListener('click', () => row.el.querySelector('.file-input').click());
  row.el.querySelector('.file-input').addEventListener('change', event => {
    const selected = [...event.target.files]; event.target.value = ''; readFiles(row, selected);
  });
  row.el.querySelector('.add-file-link').addEventListener('click', () => {
    const input = row.el.querySelector('.shared-url');
    const url = input.value.trim();
    if (!isUrl(url)) { $('editor-status').textContent = 'Use an HTTP or HTTPS shared-file URL.'; return; }
    if (row.files.length >= MAX_FILES) { $('editor-status').textContent = 'Each entry can contain up to 5 attachments.'; return; }
    const name = row.el.querySelector('.shared-label').value.trim() || new URL(url).hostname;
    row.files.push({name,status:'done',attachment:{name,url},message:'Hosted externally · recipients need access'});
    input.value = ''; row.el.querySelector('.shared-label').value = ''; row.el.querySelector('.shared-file').open = false;
    $('editor-status').textContent = ''; renderFiles(row); validate();
  });
  row.el.querySelector('.row-remove').addEventListener('click', () => {
    rows.splice(rows.indexOf(row),1); row.el.remove(); renumber(); validate();
  });
  rows.push(row); $('rows').append(row.el); renumber(); validate();
  return row;
}
function renumber() {
  rows.forEach((row,index) => {const chip=row.el.querySelector('.row-num');chip.textContent=index+1;chip.className='row-num c'+index%4;});
}
$('add-row').addEventListener('click', () => {
  if (rows.length < 200) makeRow(); else $('editor-status').textContent = 'A bundle supports up to 200 entries.';
});
$('bundle-title').addEventListener('input',validate);
$('paste-toggle').addEventListener('click', () => { $('paste-block').hidden = !$('paste-block').hidden; });
$('import-urls').addEventListener('click', () => {
  const urls = $('paste-area').value.split(/\s+/).filter(Boolean);
  if (!urls.length || urls.some(url => !isUrl(url))) { $('editor-status').textContent = 'Paste valid HTTP or HTTPS URLs, one per line.'; return; }
  if (urls.length + rows.length > 200) { $('editor-status').textContent = 'A bundle supports up to 200 entries.'; return; }
  urls.forEach(url => makeRow('',url)); $('paste-area').value=''; $('paste-block').hidden=true;
  $('editor-status').textContent = 'URLs added. Existing notes and attachments were kept.';
});
$('seal-btn').addEventListener('click', () => {
  validate(); if ($('seal-btn').disabled) return;
  try {
    const link = base + '#' + encodeBundle(currentPayload());
    if (link.length > MAX_LINK_LENGTH) throw new Error('Link exceeds the 32,000 character limit.');
    $('result-link').value = link; $('result').classList.add('show'); $('copy-btn').textContent='Copy'; $('editor-status').textContent='';
  } catch(error) { $('editor-status').textContent=errorText(error); }
});
$('copy-btn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('result-link').value); $('copy-btn').textContent='Copied'; }
  catch { $('result-link').select(); $('editor-status').textContent='Copy the selected link with your keyboard.'; }
});
function renderView() {
  if (!location.hash) { $('create-view').hidden=false; $('view-view').hidden=true; return; }
  let data;
  try { data=decodeBundle(location.hash.slice(1)); }
  catch { $('create-view').hidden=false; $('view-view').hidden=true; $('editor-status').textContent='This bundle link is invalid or incomplete.'; return; }
  $('create-view').hidden=true; $('view-view').hidden=false;
  $('view-title').textContent=data.t || 'Bundled transactions';
  const count=data.i.reduce((sum,entry)=>sum+(entry[2]?.length||0),0);
  $('view-lede').textContent='Notes and embedded files are included in this link. Shared-file and IPFS links open their original storage location.';
  $('entry-count').textContent=data.i.length+' links'+(count?' · '+count+' attachments':'');
  $('entries').replaceChildren();
  data.i.forEach(([label,url,files=[],note=''],index)=>{
    const group=document.createElement('div');group.className='entry-group';
    const link=document.createElement('a');link.className='entry';link.href=url;link.target='_blank';link.rel='noopener noreferrer';
    const chip=document.createElement('span');chip.className='entry-num c'+index%4;chip.textContent=index+1;
    const text=document.createElement('span');text.className='entry-text';
    const title=document.createElement('span');title.className='entry-label';title.textContent=label||new URL(url).hostname;
    const subtitle=document.createElement('span');subtitle.className='entry-url';subtitle.textContent=url;
    text.append(title,document.createElement('br'),subtitle);
    const go=document.createElement('span');go.className='entry-go';go.textContent='open →';
    link.append(chip,text,go);group.append(link);
    if(note){const p=document.createElement('p');p.className='entry-note';p.textContent=note;group.append(p);}
    if(files.length){
      const attachments=document.createElement('div');attachments.className='entry-attachments';
      files.forEach(file=>attachments.append(file.data!==undefined?downloadButton(file):attachmentLink(file)));
      group.append(attachments);
    }
    $('entries').append(group);
  });
  $('open-all-btn').onclick=()=>data.i.forEach((entry,index)=>setTimeout(()=>window.open(entry[1],'_blank','noopener,noreferrer'),index*120));
}
$('new-bundle-link').addEventListener('click',event=>{event.preventDefault();history.pushState('',document.title,location.pathname);renderView();});
window.addEventListener('hashchange',renderView);
window.addEventListener('popstate',renderView);
makeRow();makeRow();makeRow();renderView();
