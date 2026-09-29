import { test, expect } from '@playwright/test';
const cid = 'bafkreigh2akiscaildcw4535x3w5mdo4usg4imc6z4v5m44xqjuwkv6fhu';
async function mockStorage(page, fails = false) {
  await page.route('**/src/filecoin.js', route => route.fulfill({contentType:'text/javascript',body:`export async function connectWallet(){return {address:'0x1234567890123456789012345678901234567890',async upload(file,status){ status('Uploading…'); await new Promise(resolve=>setTimeout(resolve,150)); ${fails ? "throw new Error('Insufficient storage funds');" : `return {name:file.name,size:file.size,cid:'${cid}'};`} }}}`}));
}
test('upload an attachment, share, and open its entry without a wallet', async ({page}) => {
  await mockStorage(page); await page.goto('/');
  await page.locator('.row-url').first().fill('https://basescan.org/tx/123');
  await page.locator('.file-input').first().setInputFiles({name:'receipt.txt',mimeType:'text/plain',buffer:Buffer.from('receipt')});
  await expect(page.locator('#seal-btn')).toBeDisabled();
  await page.getByRole('button',{name:'Upload to Filecoin',exact:true}).click();
  await expect(page.getByText(/Stored on Filecoin/)).toBeVisible();
  await page.getByRole('button',{name:'Generate bundle link'}).click();
  const link = await page.locator('#result-link').inputValue();
  expect(link).not.toContain('0x1234567890123456789012345678901234567890');
  await page.goto(link);
  await expect(page.locator('.entry-attachments a')).toHaveText('receipt.txt · 7 B ↗');
  await expect(page.locator('.entry-attachments a')).toHaveAttribute('href',new RegExp('/ipfs/'+cid));
  await expect(page.locator('#create-view')).toBeHidden();
});
test('upload failure keeps file for retry and blocks incomplete bundles',async ({page})=>{
  await mockStorage(page,true); await page.goto('/');
  await page.locator('.row-url').first().fill('https://example.com');
  await page.locator('.file-input').first().setInputFiles({name:'receipt.txt',mimeType:'text/plain',buffer:Buffer.from('receipt')});
  await page.getByRole('button',{name:'Upload to Filecoin',exact:true}).click();
  await expect(page.getByText('Insufficient storage funds')).toBeVisible();
  await expect(page.locator('#seal-btn')).toBeDisabled();
  await expect(page.getByRole('button',{name:'Retry upload'})).toBeEnabled();
  await page.getByRole('button',{name:'Remove receipt.txt'}).click();
  await expect(page.locator('#seal-btn')).toBeEnabled();
});
test('legacy links render and malicious URL schemes do not',async ({page})=>{
  const hash = data=>Buffer.from(JSON.stringify(data)).toString('base64url');
  await page.goto('/#'+hash({t:'Legacy',i:[['Swap','https://example.com']]}));
  await expect(page.locator('#view-title')).toHaveText('Legacy');
  await page.goto('/#'+hash({t:'Bad',i:[['Unsafe','javascript:alert(1)']]}));
  await expect(page.locator('#editor-status')).toHaveText('This bundle link is invalid or incomplete.');
  await expect(page.locator('#view-view')).toBeHidden();
});
test('pasting URLs retains existing attachments and title edits invalidate generated links',async ({page})=>{
  await mockStorage(page); await page.goto('/');
  await page.locator('.row-url').first().fill('https://example.com');
  await page.locator('.file-input').first().setInputFiles({name:'file.txt',mimeType:'text/plain',buffer:Buffer.from('file')});
  await page.getByRole('button',{name:'Upload to Filecoin',exact:true}).click();
  await expect(page.getByText(/Stored on Filecoin/)).toBeVisible();
  await page.locator('#paste-toggle').click(); await page.locator('#paste-area').fill('https://example.org');
  await page.locator('#import-urls').click();
  await expect(page.getByText(/Stored on Filecoin/)).toBeVisible();
  await page.locator('#seal-btn').click(); await expect(page.locator('#result')).toBeVisible();
  await page.locator('#bundle-title').fill('New title'); await expect(page.locator('#result')).toBeHidden();
});
test('wallet module loads and missing wallet has a clear message',async ({page})=>{
  await page.goto('/'); await page.locator('.storage-panel summary').click();
  await page.locator('#connect-wallet').click();
  await expect(page.locator('#wallet-status')).toContainText('Install an Ethereum-compatible browser wallet',{timeout:30000});
});
test('mobile editor fits the viewport',async ({page})=>{
  await page.setViewportSize({width:375,height:812}); await page.goto('/');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);
});
test('real wallet adapter connects through EIP-1193 without requesting secrets',async ({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async()=>{
    const methods=[];
    const provider={async request({method}) { methods.push(method); if(method==='eth_chainId')return '0x13a'; if(method==='eth_requestAccounts'||method==='eth_accounts')return ['0x1234567890123456789012345678901234567890']; throw new Error('Unexpected RPC: '+method); }};
    const {connectWallet}=await import('/src/filecoin.js');
    const wallet=await connectWallet(provider);
    return {address:wallet.address,methods};
  });
  expect(result.address).toBe('0x1234567890123456789012345678901234567890');
  expect(result.methods).toContain('eth_requestAccounts');
  expect(result.methods.every(method=>['eth_requestAccounts','eth_accounts','eth_chainId'].includes(method))).toBe(true);
});
test('a rejected wallet connection leaves attachments retryable',async ({page})=>{
  await page.addInitScript(()=>{window.ethereum={request:async()=>{throw Object.assign(new Error('Rejected'),{code:4001});},on(){}};});
  await page.goto('/'); await page.locator('.row-url').first().fill('https://example.com');
  await page.locator('.file-input').first().setInputFiles({name:'file.txt',mimeType:'text/plain',buffer:Buffer.from('file')});
  await page.getByRole('button',{name:'Upload to Filecoin',exact:true}).click();
  await expect(page.locator('#wallet-status')).toContainText('Request declined');
  await expect(page.getByRole('button',{name:'Retry upload'})).toBeEnabled();
  await expect(page.locator('#seal-btn')).toBeDisabled();
});
test('operator approval requires review and confirmation; cancel does not submit',async ({page})=>{
  await page.route('**/src/filecoin.js',route=>route.fulfill({contentType:'text/javascript',body:`export async function connectWallet(){return {address:'0x1234567890123456789012345678901234567890',operator:'0x2222222222222222222222222222222222222222',async approveStorage(status){window.approvalCount=(window.approvalCount||0)+1; status('Confirming…'); return '0xabc';}}}`}));
  await page.goto('/'); await page.locator('.storage-panel summary').click();
  await page.locator('#review-approval').click();
  await expect(page.locator('#approval-dialog')).toBeVisible();
  await expect(page.locator('#approval-dialog')).toContainText('effectively unlimited');
  expect(await page.evaluate(()=>window.approvalCount||0)).toBe(0);
  await page.locator('#cancel-approval').click();
  expect(await page.evaluate(()=>window.approvalCount||0)).toBe(0);
  await page.locator('#review-approval').click(); await page.locator('#confirm-approval').click();
  await expect(page.locator('#wallet-status')).toContainText('approval confirmed');
  expect(await page.evaluate(()=>window.approvalCount)).toBe(1);
});
