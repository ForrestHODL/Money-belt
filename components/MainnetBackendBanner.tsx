import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ActionButton, Panel } from '@/components/WalletUI';
import { useColors } from '@/hooks/useColors';
import { hasBackend } from '@/services/network';
import { useWallet } from '@/context/WalletContext';

export function MainnetBackendBanner() {
  const colors = useColors();
  const router = useRouter();
  const { session, lastRefreshedAt } = useWallet();
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    void hasBackend('mainnet').then(setConfigured);
  }, [session, lastRefreshedAt]);

  if (configured !== false) return null;

  return (
    <Panel style={styles.panel}>
      <Text style={[styles.title, { color: colors.foreground }]}>Mempool backend required</Text>
      <Text style={[styles.copy, { color: colors.mutedForeground }]}>
        Mainnet has no public API. Add your Mempool URL (https or .onion) under Settings → Network before
        you sync balance or send.
      </Text>
      <ActionButton
        title="Open network settings"
        icon="globe"
        tone="secondary"
        onPress={() => router.push('/(tabs)/settings' as Href)}
      />
    </Panel>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 10, marginBottom: 4 },
  title: { fontSize: 15, fontWeight: '700' },
  copy: { fontSize: 13, lineHeight: 19 },
});