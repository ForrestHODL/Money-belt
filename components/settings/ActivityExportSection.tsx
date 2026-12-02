import React, { useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';
import { ActionButton, Eyebrow } from '@/components/WalletUI';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import { fetchWalletTxs, walletTrackedAddresses } from '@/services/bitcoin';
import { buildActivityCsv, shareActivityCsv } from '@/services/activityExport';
import { getWalletScanBounds } from '@/services/vault';

export function ActivityExportSection() {
  const colors = useColors();
  const { session, chainRefreshing } = useWallet();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function exportCsv() {
    if (!session) {
      Alert.alert('Wallet is locked', 'Unlock the wallet to export activity.');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const bounds = await getWalletScanBounds(session.network);
      const [addresses, history] = await Promise.all([
        walletTrackedAddresses(session, bounds),
        fetchWalletTxs(session, bounds),
      ]);
      if (history.length === 0) {
        Alert.alert('No activity', 'No transactions were found for this wallet.');
        return;
      }
      const csv = buildActivityCsv({
        network: session.network,
        txs: history,
        walletAddresses: new Set(addresses),
      });
      await shareActivityCsv(csv, session.network);
      setMessage(`Exported ${history.length} transaction${history.length === 1 ? '' : 's'} as CSV.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not export activity.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Eyebrow>Activity</Eyebrow>
      <Text style={[styles.panelTitle, { color: colors.foreground }]}>Export CSV</Text>
      <Text style={[styles.copy, { color: colors.mutedForeground }]}>
        Save wallet transactions as a .csv file. Amounts are net change in satoshis for your addresses.
      </Text>
      <ActionButton
        title={busy ? 'Preparing…' : 'Export activity as CSV'}
        icon="download"
        tone="secondary"
        onPress={() => void exportCsv()}
        disabled={busy || chainRefreshing || !session}
      />
      {message ? <Text style={[styles.copy, { color: colors.foreground }]}>{message}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  panelTitle: { fontSize: 15, fontWeight: '700' },
  copy: { fontSize: 12, lineHeight: 18 },
});