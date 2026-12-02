import AsyncStorage from '@react-native-async-storage/async-storage';
import { chainHttpFetch } from '@/services/httpClient';

/** Wallet chain traffic uses the Mempool REST API only (public or self-hosted). Not Esplora. */

/** Vault storage may still mention testnet for legacy records; the app only runs mainnet. */
export type BitcoinNetwork = 'testnet' | 'mainnet';

export const APP_NETWORK: BitcoinNetwork = 'mainnet';

export const SELECTED_NETWORK_KEY = 'pocket.bitcoin.selectedNetwork.v1';
export const MAINNET_MEMPOOL_DEFAULT_HINT = 'Your self-hosted Mempool API (no public mainnet explorer)';

const TESTNET_BACKEND_KEY = 'pocket.bitcoin.backend.testnet.v1';
const MAINNET_BACKEND_KEY = 'pocket.bitcoin.backend.mainnet.v1';

export function networkCoinLabel(network: BitcoinNetwork): string {
  return network === 'testnet' ? 'tBTC' : 'BTC';
}

export function networkChipLabel(network: BitcoinNetwork): string {
  return network === 'testnet' ? 'TESTNET' : 'MAINNET';
}

export function derivationPathFor(network: BitcoinNetwork): string {
  return network === 'testnet' ? "m/84'/1'/0'" : "m/84'/0'/0'";
}

export async function getPreferredNetwork(): Promise<BitcoinNetwork> {
  const raw = await AsyncStorage.getItem(SELECTED_NETWORK_KEY);
  if (raw !== 'mainnet') {
    await AsyncStorage.setItem(SELECTED_NETWORK_KEY, 'mainnet');
  }
  return 'mainnet';
}

export async function setPreferredNetwork(network: BitcoinNetwork): Promise<void> {
  if (network !== 'mainnet') {
    throw new Error('This wallet only supports Bitcoin mainnet.');
  }
  await AsyncStorage.setItem(SELECTED_NETWORK_KEY, 'mainnet');
}

function backendKey(network: BitcoinNetwork): string {
  return network === 'mainnet' ? MAINNET_BACKEND_KEY : TESTNET_BACKEND_KEY;
}

export async function getCustomBackendUrl(network: BitcoinNetwork): Promise<string | null> {
  return AsyncStorage.getItem(backendKey(network));
}

/** @deprecated Use getCustomBackendUrl('mainnet') */
export async function getCustomMainnetBackendUrl(): Promise<string | null> {
  return getCustomBackendUrl('mainnet');
}

export async function setCustomBackendUrl(network: BitcoinNetwork, url: string): Promise<void> {
  const trimmed = url.trim();
  if (!trimmed) {
    await AsyncStorage.removeItem(backendKey(network));
    return;
  }
  await AsyncStorage.setItem(backendKey(network), normalizeMempoolApiBaseUrl(trimmed));
}

export async function setCustomMainnetBackendUrl(url: string): Promise<void> {
  return setCustomBackendUrl('mainnet', url);
}

export async function clearCustomBackendUrl(network: BitcoinNetwork): Promise<void> {
  await AsyncStorage.removeItem(backendKey(network));
}

export async function clearCustomMainnetBackendUrl(): Promise<void> {
  await clearCustomBackendUrl('mainnet');
}

/** Normalize user input to a Mempool REST root. Clearnet must be https. http is allowed only for .onion. */
export function normalizeMempoolApiBaseUrl(input: string): string {
  let raw = input.trim();
  if (!raw) {
    throw new Error('Node URL is required.');
  }
  if (!/^https?:\/\//i.test(raw)) {
    raw = `https://${raw}`;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('That node URL is not valid.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Use https:// for your node, or http:// only for a .onion address.');
  }
  const onion = url.hostname.toLowerCase().endsWith('.onion');
  if (url.protocol === 'http:' && !onion) {
    throw new Error('Clearnet Mempool URLs must use https://. http:// is only allowed for .onion.');
  }
  if (!url.hostname) {
    throw new Error('That node URL is missing a host.');
  }
  let path = url.pathname.replace(/\/+$/, '');
  if (path === '' || path === '/') {
    path = '/api';
  } else if (/\/api\/v1$/i.test(path)) {
    // Mempool REST v1 root (…/api/v1/fees/recommended)
  } else if (!path.endsWith('/api')) {
    path = `${path}/api`;
  }
  url.pathname = path;
  return url.toString().replace(/\/$/, '');
}

export async function resolveMempoolApiBaseUrl(network: BitcoinNetwork): Promise<string> {
  const custom = await getCustomBackendUrl(network);
  if (custom?.trim()) {
    return normalizeMempoolApiBaseUrl(custom);
  }
  throw new Error(
    'No Mempool URL configured. Add your mainnet backend in Settings → Network or during setup.',
  );
}

/** Mempool fee estimates: GET …/v1/fees/recommended (or …/fees/recommended when base is …/api/v1). */
export function mempoolRecommendedFeesUrl(apiBase: string): string {
  const base = apiBase.replace(/\/$/, '');
  if (/\/api\/v1$/i.test(base)) {
    return `${base}/fees/recommended`;
  }
  return `${base}/v1/fees/recommended`;
}

export async function hasBackend(network: BitcoinNetwork): Promise<boolean> {
  const custom = await getCustomBackendUrl(network);
  return Boolean(custom?.trim());
}

export async function hasMainnetBackend(): Promise<boolean> {
  return hasBackend('mainnet');
}

export async function testMempoolConnection(network: BitcoinNetwork): Promise<number> {
  const base = await resolveMempoolApiBaseUrl(network);
  const response = await chainHttpFetch(`${base}/blocks/tip/height`);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || `Node returned HTTP ${response.status}.`);
  }
  const height = Number(await response.text());
  if (!Number.isFinite(height)) {
    throw new Error('Node did not return a block height.');
  }
  return height;
}

export function defaultBackendHint(_network: BitcoinNetwork = APP_NETWORK): string {
  return MAINNET_MEMPOOL_DEFAULT_HINT;
}
