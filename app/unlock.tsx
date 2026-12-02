import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { ActionButton, Eyebrow, Field, Page, Panel, Wordmark } from '@/components/WalletUI';
import { APP_NETWORK } from '@/services/network';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import {
  unlockVault,
  vaultProtectionSummary,
  vaultUsesYubi,
  vaultWasWipedMessage,
} from '@/services/vault';

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export default function UnlockScreen() {
  const colors = useColors();
  const router = useRouter();
  const {
    setSession,
    vault,
    selectedNetwork,
    calculatorUnlockPin,
    setCalculatorUnlockPin,
    lock,
    reloadVaultFromDisk,
  } = useWallet();
  const needsYubi = vaultUsesYubi(vault);
  const fromCalculator = Boolean(calculatorUnlockPin);
  const [appPin, setAppPin] = useState(calculatorUnlockPin ?? '');
  const [pivPin, setPivPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const appPinOk = appPin.length >= 6 && appPin.length <= 12;
  const pivOk = !needsYubi || (pivPin.length >= 4 && pivPin.length <= 8);

  async function unlock() {
    setBusy(true);
    setError(false);
    setMessage(
      needsYubi
        ? 'Hold the YubiKey still. This usually takes several seconds. Leave it there until the screen changes.'
        : 'Checking app PIN…',
    );
    try {
      const wallet = await unlockVault({
        appPin,
        pivPin: needsYubi ? pivPin : undefined,
        network: APP_NETWORK,
      });
      setAppPin('');
      setPivPin('');
      setCalculatorUnlockPin(null);
      setSession(wallet, { appPin });
      router.replace('/wallet-boot' as Href);
    } catch (err) {
      setError(true);
      const detail = err instanceof Error ? err.message : 'Unlock failed.';
      setMessage(detail);
      if (vaultWasWipedMessage(detail)) {
        await reloadVaultFromDisk();
        lock();
        setCalculatorUnlockPin(null);
        router.replace('/' as Href);
        return;
      }
      if (fromCalculator) {
        setCalculatorUnlockPin(null);
        router.replace('/');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      {!fromCalculator ? (
        <>
          <Wordmark subtitle="Locked" network={selectedNetwork} />
          <View style={styles.heading}>
            <Eyebrow>Network</Eyebrow>
            <Text style={[styles.copy, { color: colors.mutedForeground }]}>Bitcoin mainnet only.</Text>
          </View>
        </>
      ) : null}
      <View style={styles.heading}>
        <Eyebrow>{fromCalculator ? 'Second factor' : 'Mainnet unlock'}</Eyebrow>
        <Text style={[styles.title, { color: colors.foreground }]}>
          {needsYubi ? 'Hold YubiKey to finish unlock' : 'Unlock with app PIN'}
        </Text>
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          {vault ? vaultProtectionSummary(vault) : 'Loading vault…'}
        </Text>
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          {needsYubi
            ? 'After you tap Continue, hold the YubiKey still. The phone can take several seconds to answer. Leave the key there until the screen changes.'
            : 'Emulator testing vault. App PIN unlocks it. This is not a phone enrollment.'}
        </Text>
      </View>
      <Panel>
        {!fromCalculator ? (
          <Field
            label="App PIN"
            value={appPin}
            onChangeText={(value) => setAppPin(digitsOnly(value))}
            keyboardType="number-pad"
            secure
            testID="unlock-app-pin"
          />
        ) : null}
        {needsYubi ? (
          <Field
            label="YubiKey PIV PIN"
            value={pivPin}
            onChangeText={(value) => setPivPin(digitsOnly(value))}
            keyboardType="number-pad"
            secure
            testID="unlock-piv-pin"
          />
        ) : null}
      </Panel>
      {!appPinOk && appPin.length > 0 ? (
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          App PIN must be 6 to 12 digits.
        </Text>
      ) : null}
      {needsYubi && pivPin.length > 0 && !pivOk ? (
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          YubiKey PIV PIN must be 4 to 8 digits.
        </Text>
      ) : null}
      {message ? (
        <Text style={[styles.copy, { color: error ? colors.destructive : colors.mutedForeground }]}>
          {message}
        </Text>
      ) : null}
      <ActionButton
        title={busy ? (needsYubi ? 'Hold YubiKey, a few seconds…' : 'Unlocking…') : 'Continue'}
        icon="unlock"
        onPress={() => void unlock()}
        disabled={busy || (!fromCalculator && !appPinOk) || !pivOk || (fromCalculator && appPin.length !== 6)}
        testID="unlock-submit"
      />
      {fromCalculator ? (
        <ActionButton title="Back to calculator" icon="arrow-left" tone="quiet" onPress={() => router.replace('/')} />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 9, marginTop: 6 },
  title: { fontSize: 27, fontWeight: '700', letterSpacing: -0.7, lineHeight: 34 },
  copy: { fontSize: 13, lineHeight: 20 },
});
