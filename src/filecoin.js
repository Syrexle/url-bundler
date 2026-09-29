import { Synapse, mainnet } from '@filoz/synapse-sdk';
import { custom } from 'viem';
import { createCarFromFile } from 'filecoin-pin/core/unixfs';
import { uploadPrepared, approveStorageOperator } from './upload.js';
import { MAX_FILE_SIZE } from './bundle.js';

export async function connectWallet(provider = window.ethereum) {
  if (!provider) throw new Error('Install an Ethereum-compatible browser wallet to connect to Filecoin.');
  await provider.request({ method: 'eth_requestAccounts' });
  const chainId = '0x' + mainnet.id.toString(16);
  if (await provider.request({ method: 'eth_chainId' }) !== chainId) {
    try { await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] }); }
    catch (error) {
      if (error.code !== 4902) throw error;
      await provider.request({ method: 'wallet_addEthereumChain', params: [{ chainId, chainName: mainnet.name, nativeCurrency: mainnet.nativeCurrency, rpcUrls: mainnet.rpcUrls.default.http, blockExplorerUrls: ['https://filfox.info'] }] });
      await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    }
  }
  const [address] = await provider.request({ method: 'eth_accounts' });
  if (!address) throw new Error('No wallet account selected.');
  const assertWallet = async () => {
    const [accounts, network] = await Promise.all([provider.request({method:'eth_accounts'}),provider.request({method:'eth_chainId'})]);
    if (accounts[0]?.toLowerCase() !== address.toLowerCase() || network !== chainId) throw new Error('Wallet or network changed. Reconnect your Filecoin wallet and retry.');
  };
  await assertWallet();
  const synapse = Synapse.create({ account: address, chain: mainnet, transport: custom(provider), source: 'ledger-line', withCDN: false });
  return {
    address,
    operator: mainnet.contracts.fwss.address,
    async approveStorage(status) {
      return approveStorageOperator(synapse, assertWallet, status);
    },
    async upload(file, status) {
      if (file.size > MAX_FILE_SIZE) throw new Error('Files must be 25 MB or smaller.');
      await assertWallet();
      status('Preparing file for IPFS…');
      const car = await createCarFromFile(file);
      await uploadPrepared(synapse, car, status, assertWallet);
      return { name: file.name, size: file.size, cid: car.rootCid.toString() };
    },
  };
}
