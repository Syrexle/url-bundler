import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uploadPrepared } from '../src/upload.js';
const car = {carBytes:new Uint8Array([1,2,3]),rootCid:{toString:()=> 'cid'}};
function sdk({ready=true, complete=true}={}) {
  const calls=[];
  return {calls,storage:{
    async createContexts(options){calls.push(['contexts', options]);return ['context'];},
    async prepare(options){calls.push(['prepare',options]);return {costs:{ready},transaction:ready?null:{depositAmount:1n,includesApproval:true,execute:()=>{throw new Error('Must never fund automatically');}}};},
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
