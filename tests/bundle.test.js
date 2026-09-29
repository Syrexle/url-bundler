import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeBundle, decodeBundle, attachmentUrl, canGenerate } from '../src/bundle.js';
const cid = 'bafkreigh2akiscaildcw4535x3w5mdo4usg4imc6z4v5m44xqjuwkv6fhu';
const attachment = { name: 'receipt 日本.pdf', cid, size: 1024 };

test('existing two-field bundle URLs still decode', () => {
  const original = { t: 'Old bundle', i: [['Swap', 'https://basescan.org/tx/0x123']] };
  const hash = Buffer.from(JSON.stringify(original)).toString('base64url');
  assert.deepEqual(decodeBundle(hash), original);
});
test('attachments and unicode names survive sharing', () => {
  const payload = { t: 'Payout ✓', i: [['Swap', 'https://basescan.org/tx/1', [attachment]]] };
  assert.deepEqual(decodeBundle(encodeBundle(payload)), payload);
});
test('rejects unsafe links, malformed entries, and invalid attachments', () => {
  for (const i of [[[null, 'https://example.com']], [['X','javascript:alert(1)']], [['X','https://example.com', [{...attachment,cid:'../../evil'}]]], [['X','https://example.com', [{...attachment,size:-1}]]]]) {
    assert.throws(() => decodeBundle(Buffer.from(JSON.stringify({t:'X',i})).toString('base64url')));
  }
});
test('attachment URL is a safe IPFS gateway URL with encoded filename', () => {
  const url = new URL(attachmentUrl(attachment));
  assert.equal(url.protocol, 'https:');
  assert.equal(url.pathname, '/ipfs/' + cid);
  assert.equal(url.searchParams.get('filename'), attachment.name);
});
test('blocks sharing pending or failed files and attachments without an entry URL', () => {
  const row = {label:'',url:'https://example.com',files:[]};
  assert.equal(canGenerate([row]),true);
  for (const status of ['queued','uploading','error']) {
    assert.equal(canGenerate([{...row,files:[{status}]}]),false);
  }
  assert.equal(canGenerate([{...row,files:[{status:'done'}]}]),true);
  assert.equal(canGenerate([{...row,url:'',files:[{status:'done'}]}]),false);
  assert.equal(canGenerate([{...row,url:''}]),false);
});
