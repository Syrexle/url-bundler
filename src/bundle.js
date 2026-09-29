import { CID } from 'multiformats/cid';

export const MAX_FILE_SIZE = 25 * 1024 * 1024;
export const MAX_FILES = 5;
export function isUrl(value) {
  if (typeof value !== 'string') return false;
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol); }
  catch { return false; }
}
export function checkBundle(data) {
  if (!data || typeof data.t !== 'string' || !Array.isArray(data.i) || !data.i.length || data.i.length > 200) throw new Error('Invalid bundle.');
  for (const entry of data.i) {
    if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !isUrl(entry[1])) throw new Error('Invalid entry URL.');
    if (entry[2] !== undefined) {
      if (!Array.isArray(entry[2]) || entry[2].length > MAX_FILES) throw new Error('Invalid attachments.');
      for (const file of entry[2]) {
        if (!file || typeof file.name !== 'string' || file.name.length > 255 || !Number.isSafeInteger(file.size) || file.size < 0 || typeof file.cid !== 'string') throw new Error('Invalid attachment.');
        CID.parse(file.cid);
      }
    }
  }
  return data;
}
export function encodeBundle(data) {
  checkBundle(data);
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeBundle(hash) {
  if (hash.length > 200000) throw new Error('Bundle is too large.');
  const binary = atob(hash.replace(/-/g, '+').replace(/_/g, '/'));
  return checkBundle(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, c => c.charCodeAt(0)))));
}
export function attachmentUrl(file) {
  const cid = CID.parse(file.cid).toV1().toString();
  return 'https://ipfs.io/ipfs/' + cid + '?filename=' + encodeURIComponent(file.name);
}
export function canGenerate(rows) {
  const populated = rows.filter(row => row.url || row.files.length);
  return populated.length > 0 && populated.every(row => isUrl(row.url) && row.files.every(file => file.status === 'done'));
}
