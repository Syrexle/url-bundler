import { formatUnits } from 'viem';

// Upload preflight is read-only. Deposits are managed in the console;
// operator approval requires a separate, explicit user action.
export async function uploadPrepared(synapse, car, status, assertWallet) {
  await assertWallet();
  status('Checking storage providers and funding…');
  const contexts = await synapse.storage.createContexts({ copies: 2, metadata: { withIPFSIndexing: '' } });
  const prepared = await synapse.storage.prepare({ context: contexts, pieceSizes: [BigInt(car.carBytes.length)] });
  if (!prepared.costs.ready || prepared.transaction) {
    const { depositNeeded, needsFwssMaxApproval } = prepared.costs;
    const details = [];
    if (typeof depositNeeded === 'bigint') {
      details.push(depositNeeded > 0n
        ? 'Additional Filecoin Pay funding required for this upload: ' + formatUnits(depositNeeded, 18) + ' USDFC.'
        : 'Filecoin Pay funding is sufficient for this upload.');
    }
    if (needsFwssMaxApproval === true) {
      details.push('Storage-operator approval is missing or below the SDK-required limits. Funding alone does not grant this permission. Use Review storage approval in this app; this SDK requires maximum operator allowances.');
    } else if (needsFwssMaxApproval === false) {
      details.push('Storage-operator approval is already set.');
    }
    const address = synapse.client?.account?.address;
    if (address) details.push('Connected account: ' + address + ' (Filecoin mainnet).');
    details.push('Check this same account at pay.filecoin.cloud/console, then retry.');
    throw new Error(details.join(' '));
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

// Called only after the user reviews the explicit operator-permission dialog.
export async function approveStorageOperator(synapse, assertWallet, status) {
  await assertWallet();
  status('Review the storage-operator approval transaction in your wallet…');
  const hash = await synapse.payments.approveService();
  status('Waiting for storage approval confirmation… Transaction: ' + hash);
  const receipt = await synapse.readClient.waitForTransactionReceipt({ hash, timeout: 180000 });
  if (receipt.status !== 'success') throw new Error('Storage approval transaction reverted.');
  return hash;
}
