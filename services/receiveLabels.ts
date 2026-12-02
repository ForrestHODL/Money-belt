import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BitcoinNetwork } from '@/services/network';

const LABELS_KEY = 'pocket.bitcoin.receiveLabels.v1';

type LabelStore = Partial<Record<BitcoinNetwork, Record<string, string>>>;

async function readStore(): Promise<LabelStore> {
  const raw = await AsyncStorage.getItem(LABELS_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as LabelStore;
  } catch {
    return {};
  }
}

async function writeStore(store: LabelStore): Promise<void> {
  await AsyncStorage.setItem(LABELS_KEY, JSON.stringify(store));
}

export async function getReceiveLabel(network: BitcoinNetwork, receiveIndex: number): Promise<string> {
  const store = await readStore();
  return store[network]?.[String(receiveIndex)]?.trim() ?? '';
}

/** All receive-address labels for one network (key = receive index string). */
export async function getReceiveLabelMap(network: BitcoinNetwork): Promise<Record<string, string>> {
  const store = await readStore();
  return { ...(store[network] ?? {}) };
}

export async function setReceiveLabel(
  network: BitcoinNetwork,
  receiveIndex: number,
  label: string,
): Promise<void> {
  const store = await readStore();
  const trimmed = label.trim();
  const networkLabels = { ...(store[network] ?? {}) };
  if (!trimmed) {
    delete networkLabels[String(receiveIndex)];
  } else {
    networkLabels[String(receiveIndex)] = trimmed;
  }
  store[network] = networkLabels;
  await writeStore(store);
}
