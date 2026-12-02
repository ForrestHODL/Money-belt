import AsyncStorage from '@react-native-async-storage/async-storage';

const AUTO_LOCK_KEY = 'pocket.bitcoin.autoLock.v1';

export type AutoLockOption = {
  id: string;
  label: string;
  /** Milliseconds after backgrounding. 0 locks as soon as the app leaves the foreground. */
  delayMs: number;
};

export const AUTO_LOCK_OPTIONS: AutoLockOption[] = [
  { id: 'immediate', label: 'Immediately', delayMs: 0 },
  { id: '1m', label: '1 minute', delayMs: 60_000 },
  { id: '2m', label: '2 minutes', delayMs: 120_000 },
  { id: '5m', label: '5 minutes', delayMs: 300_000 },
  { id: '15m', label: '15 minutes', delayMs: 900_000 },
];

/** Max time the seed may stay in memory while the app can stay in the foreground (re-unlock needs PIN + YubiKey). */
export const UNLOCKED_SESSION_MAX_MS = 900_000;

export const DEFAULT_AUTO_LOCK_OPTION_ID = '15m';

export function autoLockOptionById(id: string): AutoLockOption {
  return (
    AUTO_LOCK_OPTIONS.find((option) => option.id === id) ??
    AUTO_LOCK_OPTIONS.find((option) => option.id === DEFAULT_AUTO_LOCK_OPTION_ID) ??
    AUTO_LOCK_OPTIONS[0]
  );
}

export async function getAutoLockOptionId(): Promise<string> {
  const raw = await AsyncStorage.getItem(AUTO_LOCK_KEY);
  if (raw && AUTO_LOCK_OPTIONS.some((o) => o.id === raw)) {
    return raw;
  }
  return DEFAULT_AUTO_LOCK_OPTION_ID;
}

export async function setAutoLockOptionId(id: string): Promise<void> {
  if (!AUTO_LOCK_OPTIONS.some((o) => o.id === id)) {
    throw new Error('Unknown auto-lock option.');
  }
  await AsyncStorage.setItem(AUTO_LOCK_KEY, id);
}
