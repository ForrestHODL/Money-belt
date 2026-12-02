import AsyncStorage from '@react-native-async-storage/async-storage';

const BALANCE_UNIT_KEY = 'pocket.bitcoin.balanceUnit.v1';

export type BalanceDisplayUnit = 'btc' | 'sats';

export const DEFAULT_BALANCE_DISPLAY_UNIT: BalanceDisplayUnit = 'sats';

export async function getBalanceDisplayUnit(): Promise<BalanceDisplayUnit> {
  const raw = await AsyncStorage.getItem(BALANCE_UNIT_KEY);
  if (raw === 'btc' || raw === 'sats') {
    return raw;
  }
  return DEFAULT_BALANCE_DISPLAY_UNIT;
}

export async function setBalanceDisplayUnit(unit: BalanceDisplayUnit): Promise<void> {
  await AsyncStorage.setItem(BALANCE_UNIT_KEY, unit);
}
