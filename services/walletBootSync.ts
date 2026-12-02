import { hasBackend, testMempoolConnection } from '@/services/network';

export type WalletBootSyncResult = {
  ok: boolean;
  error?: string;
};

/** After Tor (if needed): ping Mempool tip height, then run wallet chain refresh. */
export async function syncMempoolAfterUnlock(
  onStatus: (message: string) => void,
  refresh: () => Promise<void>,
): Promise<WalletBootSyncResult> {
  const configured = await hasBackend('mainnet');
  if (!configured) {
    onStatus('No Mempool URL saved. Add one under Settings → Network.');
    return { ok: false, error: 'No Mempool URL configured.' };
  }

  onStatus('Testing Mempool connection…');
  try {
    const height = await testMempoolConnection('mainnet');
    onStatus(`Mempool connected (tip ${height.toLocaleString('en-US')}). Syncing wallet…`);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Mempool connection failed.';
    onStatus('Could not reach Mempool. Check URL and network.');
    return { ok: false, error: detail };
  }

  try {
    await refresh();
    onStatus('Wallet is ready.');
    return { ok: true };
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Wallet sync failed.';
    onStatus('Mempool responded but wallet sync failed.');
    return { ok: false, error: detail };
  }
}