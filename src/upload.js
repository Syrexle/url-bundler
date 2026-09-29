// The payment preflight is deliberately read-only. Funding/allowances are managed
// by the owner in Filecoin's console, never granted automatically by this app.
export async function uploadPrepared(synapse, car, status, assertWallet) {
  await assertWallet();
  status('Checking storage providers and funding…');
  const contexts = await synapse.storage.createContexts({ copies: 2, metadata: { withIPFSIndexing: '' } });
  const prepared = await synapse.storage.prepare({ context: contexts, pieceSizes: [BigInt(car.carBytes.length)] });
  if (!prepared.costs.ready || prepared.transaction) {
    throw new Error('Fund and authorize storage in the Filecoin console, then retry. Your wallet needs FIL for gas and your Filecoin Pay account needs USDFC.');
  }
  await assertWallet();
  status('Uploading — approve any requests in your wallet…');
  const result = await synapse.storage.upload(car.carBytes, {
    contexts,
    pieceMetadata: { ipfsRootCID: car.rootCid.toString() },
    callbacks: {
      onProgress: bytes => status('Uploading ' + Math.min(100, Math.round(bytes / car.carBytes.length * 100)) + '%…'),
      onPiecesAdded: () => status('Confirming storage on Filecoin…'),
    },
  });
  if (!result.complete) throw new Error('Storage did not complete on both providers. Some data may already be stored and billed; check the Filecoin console before retrying.');
  return result;
}
