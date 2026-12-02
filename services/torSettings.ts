import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const TOR_ENABLED_KEY = 'pocket.bitcoin.tor.enabled.v1';

export function isOnionHost(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith('.onion');
  } catch {
    return false;
  }
}

export async function getTorEnabled(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(TOR_ENABLED_KEY);
  if (raw == null) {
    return true;
  }
  return raw === '1';
}

export async function setTorEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(TOR_ENABLED_KEY, enabled ? '1' : '0');
}

/** True when this request should use the in-app Tor client (Android only). */
export async function shouldUseTorForUrl(url: string): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return false;
  }
  if (!(await getTorEnabled())) {
    return false;
  }
  return isOnionHost(url);
}
