import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Eyebrow } from '@/components/WalletUI';
import { MempoolBackendPanel } from '@/components/MempoolBackendPanel';
import { useColors } from '@/hooks/useColors';
import { defaultBackendHint, type BitcoinNetwork } from '@/services/network';

type Props = {
  network: BitcoinNetwork;
};

export function NetworkSettingsSection({ network }: Props) {
  const colors = useColors();

  return (
    <View style={styles.root}>
      <Eyebrow>Bitcoin {network}</Eyebrow>
      <Text style={[styles.copy, { color: colors.mutedForeground }]}>
        Mainnet has no public explorer. Point at your Mempool API before sync or send. Receive discovery
        scans up to 20 unused addresses beyond the last used index (BIP44 gap).
      </Text>
      <MempoolBackendPanel network={network} mode="settings" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10 },
  copy: { fontSize: 13, lineHeight: 20 },
});
