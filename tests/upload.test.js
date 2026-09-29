import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uploadPrepared } from '../src/upload.js';
const car = {carBytes:new Uint8Array([1,2,3]),rootCid:{toString:()=> 'cid'}};
function sdk({ready=true, complete=true}={}) {
  const calls=[];
  return {calls,storage:{
    async createContexts(options){calls.push(['contexts', options]);return ['context'];},
    async prepare(options){calls.push(['prepare',options]);return {costs:{ready,depositNeeded:ready?0n:1n,needsFwssMaxApproval:!ready},transaction:ready?null:{depositAmount:1n,includesApproval:true,execute:()=>{throw new Error('Must never fund automatically');}}};},
    async upload(bytes,options){calls.push(['upload',bytes,options]);return {complete};}
  }};
}
test('uses the same IPFS-indexed context for cost checking and upload',async()=>{
  const client=sdk(); await uploadPrepared(client,car,()=>{},()=>{});
  assert.equal(client.calls[0][1].metadata.withIPFSIndexing,'');
  assert.deepEqual(client.calls[1][1].pieceSizes,[3n]);
  assert.deepEqual(client.calls[1][1].context,client.calls[2][2].contexts);
  assert.equal(client.calls[2][2].pieceMetadata.ipfsRootCID,'cid');
});
test('insufficient funding or approval stops before upload and never auto-funds',async()=>{
  const client=sdk({ready:false});
  await assert.rejects(()=>uploadPrepared(client,car,()=>{},()=>{}),/fund|authoriz/i);
  assert.equal(client.calls.length,2);
});
test('incomplete replication is not reported as success',async()=>{
  await assert.rejects(()=>uploadPrepared(sdk({complete:false}),car,()=>{},()=>{}),/complete/i);
});
test('changed wallet stops the upload after preparation',async()=>{
  const client=sdk(); let checks=0;
  await assert.rejects(()=>uploadPrepared(client,car,()=>{},()=>{if(++checks===2) throw new Error('Wallet changed');}),/Wallet changed/);
  assert.equal(client.calls.length,2);
});
test('funded account with missing approval reports only the approval blocker', async () => {
  const client=sdk();
  client.storage.prepare=async()=>({costs:{ready:false,depositNeeded:0n,needsFwssMaxApproval:true},transaction:{}});
  await assert.rejects(()=>uploadPrepared(client,car,()=>{},()=>{}),error=>{
    assert.match(error.message,/storage.operator approval/i);
    assert.match(error.message,/funding.*sufficient/i);
    assert.doesNotMatch(error.message,/needs FIL|deposit another/i);
    return true;
  });
});
test('deposit shortfall reports the exact additional USDFC amount', async () => {
  const client=sdk();
  client.storage.prepare=async()=>({costs:{ready:false,depositNeeded:125000000000000000n,needsFwssMaxApproval:false},transaction:{}});
  await assert.rejects(()=>uploadPrepared(client,car,()=>{},()=>{}),error=>{
    assert.match(error.message,/0\.125 USDFC/);
    assert.match(error.message,/approval.*already set/i);
    return true;
  });
});
test('both missing requirements are reported together', async () => {
  const client=sdk();
  client.storage.prepare=async()=>({costs:{ready:false,depositNeeded:1000000000000000000n,needsFwssMaxApproval:true},transaction:{}});
  await assert.rejects(()=>uploadPrepared(client,car,()=>{},()=>{}),error=>{
    assert.match(error.message,/1 USDFC/); assert.match(error.message,/storage.operator approval/i); return true;
  });
});
test('explicit approval waits for confirmation and does not deposit',async()=>{
  const {approveStorageOperator}=await import('../src/upload.js');
  const calls=[];
  const client={payments:{async approveService(){calls.push('approve');return '0xabc';}},readClient:{async waitForTransactionReceipt({hash}){assert.equal(hash,'0xabc');calls.push('confirmed');return {status:'success'};}}};
  assert.equal(await approveStorageOperator(client,async()=>calls.push('wallet'),()=>{}),'0xabc');
  assert.deepEqual(calls,['wallet','approve','confirmed']);
});
test('reverted operator approval is reported as a failure',async()=>{
  const {approveStorageOperator}=await import('../src/upload.js');
  const client={payments:{async approveService(){return '0xabc';}},readClient:{async waitForTransactionReceipt(){return {status:'reverted'};}}};
  await assert.rejects(()=>approveStorageOperator(client,async()=>{},()=>{}),/reverted/);
});
