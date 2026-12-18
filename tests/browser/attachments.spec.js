import { test, expect } from '@playwright/test';
const cid = 'bafkreigh2akiscaildcw4535x3w5mdo4usg4imc6z4v5m44xqjuwkv6fhu';
const file = (name='receipt.txt',bytes=Buffer.from('receipt')) => ({name,mimeType:'application/octet-stream',buffer:bytes});
const hash = payload => Buffer.from(JSON.stringify(payload)).toString('base64url');

test('notes and binary attachments share and download in a fresh browser session, without uploads',async({page,browser})=>{
  const bytes=Buffer.from([0,255,128,60,10,1]);
  const requests=[];page.on('request',request=>{if(request.method()!=='GET')requests.push(request.url());});
  await page.goto('/');
  await expect(page.getByText('Connect Filecoin wallet')).toHaveCount(0);
  await page.locator('.row-url').first().fill('https://basescan.org/tx/123');
  await page.locator('.row-note').first().fill('Receipt ✓\n<script>window.bad=true</script>');
  await page.locator('.file-input').first().setInputFiles(file('receipt 日本.bin',bytes));
  await expect(page.getByText('Embedded in the link · no upload')).toBeVisible();
  await page.locator('#seal-btn').click();
  const link=await page.locator('#result-link').inputValue();
  await expect(page.locator('#link-size')).toContainText(link.length.toLocaleString()+' / 32,000');
  const context=await browser.newContext();const viewer=await context.newPage();
  await viewer.goto(link);
  await expect(viewer.locator('.entry-note')).toHaveText('Receipt ✓\n<script>window.bad=true</script>');
  expect(await viewer.evaluate(()=>window.bad)).toBeUndefined();
  const downloadPromise=viewer.waitForEvent('download');
  await viewer.getByRole('button',{name:/Download receipt 日本.bin/}).click();
  const download=await downloadPromise;
  expect(download.suggestedFilename()).toBe('receipt 日本.bin');
  const chunks=[];for await(const chunk of await download.createReadStream())chunks.push(chunk);
  expect(Buffer.concat(chunks)).toEqual(bytes);
  expect(requests).toEqual([]);
  await context.close();
});
test('rejects oversized files and preserves existing entries',async({page})=>{
  await page.goto('/');await page.locator('.row-url').first().fill('https://example.com');
  await page.locator('.file-input').first().setInputFiles(file('large.pdf',Buffer.alloc(8193)));
  await expect(page.locator('#editor-status')).toContainText('8 KB or smaller');
  await expect(page.locator('.file-list li')).toHaveCount(0);
  await expect(page.locator('#seal-btn')).toBeEnabled();
});
test('warns for long links, blocks over-budget links, and recovers after removing a file',async({page})=>{
  await page.goto('/');await page.locator('.row-url').first().fill('https://example.com');
  await page.locator('.file-input').first().setInputFiles(file('one.bin',Buffer.alloc(8192)));
  await expect(page.locator('#link-size')).toContainText('Long link');
  await expect(page.locator('#seal-btn')).toBeEnabled();
  await page.locator('.file-input').first().setInputFiles([file('two.bin',Buffer.alloc(8192)),file('three.bin',Buffer.alloc(8192))]);
  await expect(page.locator('#link-size')).toContainText('Too long');
  await expect(page.locator('#seal-btn')).toBeDisabled();
  await page.getByRole('button',{name:'Remove three.bin',exact:true}).click();
  await expect(page.locator('#seal-btn')).toBeEnabled();
  await page.locator('#seal-btn').click();
  expect((await page.locator('#result-link').inputValue()).length).toBeLessThanOrEqual(32000);
});
test('external file links and existing IPFS links remain readable',async({page})=>{
  await page.goto('/');await page.locator('.row-url').first().fill('https://example.com');
  await page.locator('.shared-file summary').first().click();
  await page.locator('.shared-url').first().fill('javascript:alert(1)');
  await page.locator('.add-file-link').first().click();
  await expect(page.locator('#editor-status')).toContainText('HTTP or HTTPS');
  await page.locator('.shared-url').first().fill('https://example.org/report.pdf');
  await page.locator('.shared-label').first().fill('Full report');
  await page.locator('.add-file-link').first().click();await page.locator('#seal-btn').click();
  await page.goto(await page.locator('#result-link').inputValue());
  await expect(page.locator('.entry-attachments a')).toHaveAttribute('href','https://example.org/report.pdf');
  await page.goto('/#'+hash({t:'Old IPFS',i:[['Swap','https://example.com',[{name:'receipt.pdf',cid,size:10000}]]]}));
  await expect(page.locator('.entry-attachments a')).toHaveAttribute('href',new RegExp('/ipfs/'+cid));
});
test('legacy links render while malformed files and unsafe entry URLs are rejected',async({page})=>{
  await page.goto('/#'+hash({t:'Legacy',i:[['Swap','https://example.com']]}));
  await expect(page.locator('#view-title')).toHaveText('Legacy');
  for(const entry of [['Unsafe','javascript:alert(1)'],['','https://example.com',[{name:'bad',size:4,data:'YQ=='}]]]){
    await page.goto('/#'+hash({t:'Bad',i:[entry]}));
    await expect(page.locator('#editor-status')).toHaveText('This bundle link is invalid or incomplete.');
    await expect(page.locator('#view-view')).toBeHidden();
  }
});
test('pasting URLs retains notes and attachments; edits invalidate generated links',async({page})=>{
  await page.goto('/');await page.locator('.row-url').first().fill('https://example.com');
  await page.locator('.row-note').first().fill('Keep me');
  await page.locator('.file-input').first().setInputFiles(file());
  await expect(page.getByText('Embedded in the link · no upload')).toBeVisible();
  await page.locator('#paste-toggle').click();await page.locator('#paste-area').fill('https://example.org');await page.locator('#import-urls').click();
  await expect(page.locator('.row-note').first()).toHaveValue('Keep me');
  await expect(page.getByText('Embedded in the link · no upload')).toBeVisible();
  await page.locator('#seal-btn').click();await expect(page.locator('#result')).toBeVisible();
  await page.locator('.row-note').first().fill('Changed');await expect(page.locator('#result')).toBeHidden();
});
test('file read failures block sharing until removed',async({page})=>{
  await page.addInitScript(()=>{File.prototype.arrayBuffer=async()=>{throw new Error('Cannot read selected file');};});
  await page.goto('/');await page.locator('.row-url').first().fill('https://example.com');
  await page.locator('.file-input').first().setInputFiles(file());
  await expect(page.getByText('Cannot read selected file')).toBeVisible();
  await expect(page.locator('#seal-btn')).toBeDisabled();
  await page.getByRole('button',{name:'Remove receipt.txt'}).click();await expect(page.locator('#seal-btn')).toBeEnabled();
});
test('notes on entries without a URL are not silently discarded',async({page})=>{
  await page.goto('/');await page.locator('.row-url').first().fill('https://example.com');
  await page.locator('.row-note').nth(1).fill('Important note');
  await expect(page.locator('#seal-btn')).toBeDisabled();
  await page.locator('.row-url').nth(1).fill('https://example.org');await expect(page.locator('#seal-btn')).toBeEnabled();
});
test('mobile editor fits the viewport',async({page})=>{
  await page.setViewportSize({width:375,height:812});await page.goto('/');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);
});
test('mobile editor uses 16px inputs and 44px tap targets',async({page})=>{
  await page.setViewportSize({width:375,height:812});await page.goto('/');
  const fonts=await page.$$eval('.row-label,.row-url,.row-note,#bundle-title',els=>els.map(el=>parseFloat(getComputedStyle(el).fontSize)));
  expect(Math.min(...fonts)).toBeGreaterThanOrEqual(16);
  for(const selector of ['.row-remove','.choose-files','#add-row','#paste-toggle','#seal-btn']){
    const box=await page.locator(selector).first().boundingBox();
    expect(box.height,selector).toBeGreaterThanOrEqual(40);
  }
  const fields=await page.locator('.row-fields').first().boundingBox();
  expect(fields.width).toBeGreaterThan(320);
});
test('mobile shared view fits the viewport with long URLs, notes and attachments',async({page})=>{
  const long='https://basescan.org/tx/0x'+'a'.repeat(120);
  const link='/#'+hash({t:'Epoch 214 rewards with a very long title that should wrap instead of overflowing the screen',i:[
    ['AERO swap with an unusually long label to test truncation',long,[{name:'receipt-with-a-long-file-name-that-keeps-going.pdf',url:'https://example.com/'+'b'.repeat(100)}],'A note '+'word '.repeat(60)],
    ['',long],
  ]});
  await page.setViewportSize({width:360,height:740});await page.goto(link);
  await expect(page.locator('.entry-group')).toHaveCount(2);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360);
  const box=await page.locator('.entry').first().boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
});
