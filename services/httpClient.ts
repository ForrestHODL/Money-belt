import { Platform } from 'react-native';
import { clearnetHttpFetch, ensureTorRunning, torHttpFetch } from 'tor-network';
import { formatChainHttpError } from '@/services/chainErrors';
import { shouldUseTorForUrl } from '@/services/torSettings';

export async function chainHttpFetch(url: string, init?: RequestInit): Promise<Response> {
  try {
    if (await shouldUseTorForUrl(url)) {
      await ensureTorRunning();
      return await torHttpFetch(url, init);
    }
    if (Platform.OS === 'android') {
      return await clearnetHttpFetch(url, init);
    }
    return await fetch(url, init);
  } catch (error) {
    throw new Error(formatChainHttpError(error, url));
  }
}
