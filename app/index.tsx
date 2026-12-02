import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GraphingCalculatorShell } from '@/components/GraphingCalculatorShell';
import { useWallet } from '@/context/WalletContext';
import {
  getPreferredNetwork,
  type BitcoinNetwork,
} from '@/services/network';
import { loadVault, unlockVault, vaultUsesYubi } from '@/services/vault';

export default function CalculatorHomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ready, vault, setSession, setCalculatorUnlockPin } = useWallet();
  const [unlockBusy, setUnlockBusy] = useState(false);

  const tryUnlock = useCallback(
    async (pin: string) => {
      if (!vault || unlockBusy || pin.length !== 6) return;
      setUnlockBusy(true);
      try {
        const network: BitcoinNetwork = await getPreferredNetwork();
        if (vaultUsesYubi(vault)) {
          setCalculatorUnlockPin(pin);
          router.push('/unlock' as Href);
          return;
        }
        const wallet = await unlockVault({ appPin: pin, network });
        setSession(wallet, { appPin: pin });
        router.replace('/wallet-boot' as Href);
      } catch {
        // Stay silent on wrong PIN (calculator disguise).
      } finally {
        setUnlockBusy(false);
      }
    },
    [router, setCalculatorUnlockPin, setSession, unlockBusy, vault],
  );

  if (!ready) {
    return <View style={styles.boot} />;
  }

  return (
    <View style={[styles.boot, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <GraphingCalculatorShell
        showSettings={!vault}
        onOpenSettings={() => router.push('/calculator-settings' as Href)}
        onPinAttempt={(pin) => void tryUnlock(pin)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  boot: { flex: 1, backgroundColor: '#1b1b1f' },
});
