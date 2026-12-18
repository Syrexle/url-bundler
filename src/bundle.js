import { CID } from 'multiformats/cid';

export const MAX_FILE_SIZE = 8 * 1024;
export const MAX_FILES = 5;
export const MAX_NOTE_LENGTH = 4000;
export const MAX_LINK_LENGTH = 32000;
export const LINK_WARNING_LENGTH = 2000;

export function isUrl(value) {
  if (typeof value !== 'string') return false;
  try { return ['http:', 'https:'].includes(new URL(value).protocol); }
  catch { return false; }
}
export function embeddedBytes(file) {
  if (typeof file.data !== 'string' || file.data.length > Math.ceil(MAX_FILE_SIZE / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(file.data)) throw new Error('Invalid embedded file.');
  const binary = atob(file.data);
  if (binary.length !== file.size || binary.length > MAX_FILE_SIZE || btoa(binary) !== file.data) throw new Error('Embedded file size or encoding is invalid.');
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
export async function embedFile(file) {
  if (file.size > MAX_FILE_SIZE || file.name.length > 255) throw new Error('Choose a file up to 8 KB with a name under 256 characters, or add a shared-file link.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > MAX_FILE_SIZE) throw new Error('File exceeds the 8 KB limit.');
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return { name: file.name, size: bytes.length, data: btoa(binary) };
}
export function checkBundle(data) {
  if (!data || typeof data.t !== 'string' || !Array.isArray(data.i) || !data.i.length || data.i.length > 200) throw new Error('Invalid bundle.');
  for (const entry of data.i) {
    if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !isUrl(entry[1])) throw new Error('Invalid entry URL.');
    if (entry[3] !== undefined && (typeof entry[3] !== 'string' || entry[3].length > MAX_NOTE_LENGTH)) throw new Error('Entry note exceeds the 4,000 character limit.');
    if (entry[2] !== undefined) {
      if (!Array.isArray(entry[2]) || entry[2].length > MAX_FILES) throw new Error('Invalid attachments.');
      for (const file of entry[2]) {
        if (!file || typeof file.name !== 'string' || !file.name || file.name.length > 255) throw new Error('Invalid attachment name.');
        const kinds = ['data', 'cid', 'url'].filter(key => Object.hasOwn(file, key));
        if (kinds.length !== 1) throw new Error('Invalid attachment format.');
        if (kinds[0] === 'url') {
          if (!isUrl(file.url)) throw new Error('Invalid shared-file URL.');
        } else {
          if (!Number.isSafeInteger(file.size) || file.size < 0) throw new Error('Invalid attachment size.');
          if (kinds[0] === 'data') embeddedBytes(file);
          else { if (typeof file.cid !== 'string') throw new Error('Invalid IPFS reference.'); CID.parse(file.cid); }
        }
      }
    }
  }
  return data;
}
export function bundleLinkLength(data, base) {
  checkBundle(data);
  return base.length + 1 + Math.ceil(new TextEncoder().encode(JSON.stringify(data)).length * 4 / 3);
}
export function encodeBundle(data) {
  checkBundle(data);
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  if (Math.ceil(bytes.length * 4 / 3) > MAX_LINK_LENGTH) throw new Error('Bundle exceeds the 32,000 character link limit. Remove a file, shorten notes, or use a shared-file link.');
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeBundle(hash) {
  // Preserve the old reader limit for existing links; new links use a smaller cap.
  if (hash.length > 200000) throw new Error('Bundle is too large.');
  const binary = atob(hash.replace(/-/g, '+').replace(/_/g, '/'));
  return checkBundle(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, c => c.charCodeAt(0)))));
}
export function attachmentUrl(file) {
  if (file.url !== undefined) { if (!isUrl(file.url)) throw new Error('Invalid shared-file URL.'); return file.url; }
  const cid = CID.parse(file.cid).toV1().toString();
  return 'https://ipfs.io/ipfs/' + cid + '?filename=' + encodeURIComponent(file.name);
}
export function canGenerate(rows) {
  const populated = rows.filter(row => row.url || row.files.length || row.note?.trim());
  return populated.length > 0 && populated.every(row => isUrl(row.url) && row.files.every(file => file.status === 'done'));
}
