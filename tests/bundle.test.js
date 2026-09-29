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

test('embedded binary files and entry notes survive a bundle round trip', () => {
  const bytes = Uint8Array.from([0, 255, 128, 60, 10]);
  const payload = {t:'Receipt',i:[['Swap','https://example.com',[{name:'tiny.bin',size:5,data:Buffer.from(bytes).toString('base64')}],'Paid ✓\nSecond line']]};
  assert.deepEqual(decodeBundle(encodeBundle(payload)),payload);
});
test('shared attachment URLs work alongside old IPFS references', () => {
  const external = {name:'Full report',url:'https://example.com/shared/report.pdf'};
  const payload = {t:'Links',i:[['Swap','https://example.com',[external,attachment],'Note']]};
  assert.deepEqual(decodeBundle(encodeBundle(payload)),payload);
  assert.equal(attachmentUrl(external),external.url);
});
test('rejects malformed embedded files, size mismatches, unsafe shared links and oversized notes', () => {
  const invalid = [
    {name:'bad',size:1,data:'!!!!'},
    {name:'bad',size:100,data:'YQ=='},
    {name:'big',size:8193,data:Buffer.alloc(8193).toString('base64')},
    {name:'unsafe',url:'javascript:alert(1)'},
    {name:'ambiguous',url:'https://example.com',data:'YQ==',size:1},
  ];
  for(const file of invalid) assert.throws(()=>encodeBundle({t:'',i:[['','https://example.com',[file]]]}));
  assert.throws(()=>encodeBundle({t:'',i:[['','https://example.com',[],'x'.repeat(4001)]]}));
});
test('notes without a transaction URL prevent silent data loss',()=>{
  assert.equal(canGenerate([{label:'',url:'',files:[],note:'Keep this note'}]),false);
  assert.equal(canGenerate([{label:'',url:'https://example.com',files:[],note:''},{label:'',url:'',files:[],note:'Keep this note'}]),false);
});
test('generated bundle payloads cannot exceed the link budget',()=>{
  assert.throws(()=>encodeBundle({t:'x'.repeat(32000),i:[['','https://example.com']]}),/large|long|limit/i);
});
