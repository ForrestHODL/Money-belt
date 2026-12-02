import React, { useCallback, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Eyebrow, Page, Panel, Wordmark } from '@/components/WalletUI';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import { formatBalance, isTxConfirmed } from '@/services/bitcoin';
import { networkCoinLabel } from '@/services/network';
import type { WalletUtxoRow } from '@/services/bitcoin';

function UtxoRow({
  row,
  coin,
  unit,
  colors,
  onCopied,
}: {
  row: WalletUtxoRow;
  coin: string;
  unit: 'btc' | 'sats';
  colors: ReturnType<typeof useColors>;
  onCopied: (label: string) => void;
}) {
  const confirmed = isTxConfirmed(row.status);
  const heading = row.label?.trim()
    ? row.label.trim()
    : row.keyChain === 0
      ? `Index ${row.keyIndex}`
      : 'Change';
  return (
    <Panel style={!confirmed ? [styles.pendingPanel, { borderColor: colors.border }] : undefined}>
      <Eyebrow>{heading}</Eyebrow>
      <View style={styles.rowTop}>
        <Text style={[styles.amount, { color: colors.foreground }]}>
          {formatBalance(row.value, unit, coin)}
          {!confirmed ? (
            <Text style={{ color: colors.mutedForeground, fontWeight: '600' }}> (unconfirmed)</Text>
          ) : null}
        </Text>
        {confirmed ? (
          <View
            style={[
              styles.statusChip,
              {
                backgroundColor: colors.primary,
                borderColor: colors.border,
              },
            ]}
          >
            <Text
              style={{
                color: colors.primaryForeground,
                fontSize: 11,
                fontWeight: '700',
              }}
            >
              Confirmed
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>Output</Text>
      <Text style={[styles.metaValue, { color: colors.foreground }]}>
        #{row.vout} · {row.value.toLocaleString()} sats
      </Text>
      <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>Address</Text>
      <Text style={[styles.mono, { color: colors.foreground }]} selectable>
        {row.address}
      </Text>
      <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>Derivation</Text>
      <Text style={[styles.metaValue, { color: colors.foreground }]} selectable>
        {row.derivationPath}
      </Text>
      <Text style={[styles.metaLabel, { color: colors.mutedForeground }]}>Transaction ID</Text>
      <Text style={[styles.mono, { color: colors.foreground }]} selectable>
        {row.txid}
      </Text>
      {confirmed && row.status.block_height != null ? (
        <Text style={[styles.metaFoot, { color: colors.mutedForeground }]}>
          Block {row.status.block_height.toLocaleString()}
          {row.status.block_time
            ? ` · ${new Date(row.status.block_time * 1000).toLocaleString()}`
            : ''}
        </Text>
      ) : !confirmed ? (
        <Text style={[styles.metaFoot, { color: colors.mutedForeground }]}>Waiting for first confirmation</Text>
      ) : null}
      <View style={styles.copyRow}>
        <Pressable
          onPress={() => {
            void Clipboard.setStringAsync(row.txid).then(() =>
              onCopied(`Transaction ID copied (${row.txid.slice(0, 8)}…)`),
            );
          }}
          style={[styles.copyChip, { borderColor: colors.border, backgroundColor: colors.secondary }]}
        >
          <Feather name="copy" size={12} color={colors.foreground} />
          <Text style={[styles.copyLabel, { color: colors.foreground }]}>Copy transaction ID</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            void Clipboard.setStringAsync(row.address).then(() =>
              onCopied(`Address copied (${row.address.slice(0, 8)}…)`),
            );
          }}
          style={[styles.copyChip, { borderColor: colors.border, backgroundColor: colors.secondary }]}
        >
          <Feather name="copy" size={12} color={colors.foreground} />
          <Text style={[styles.copyLabel, { color: colors.foreground }]}>Copy address</Text>
        </Pressable>
      </View>
    </Panel>
  );
}

export default function UtxosScreen() {
  const colors = useColors();
  const { session, refresh, selectedNetwork, balanceDisplayUnit, utxoRows, utxosLoaded, chainRefreshing, error } =
    useWallet();
  const network = session?.network ?? selectedNetwork;
  const coin = networkCoinLabel(network);
  const [toast, setToast] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (session) void refresh();
    }, [session, refresh]),
  );

  const totalSats = utxoRows.reduce((sum, row) => sum + row.value, 0);
  const sortedRows = [...utxoRows].sort((a, b) => {
    const aConfirmed = isTxConfirmed(a.status);
    const bConfirmed = isTxConfirmed(b.status);
    if (aConfirmed !== bConfirmed) return aConfirmed ? 1 : -1;
    return b.value - a.value;
  });
  const initialLoad = session != null && !utxosLoaded && !error;

  function showCopied(label: string) {
    setToast(label);
    setTimeout(() => setToast(null), 2000);
  }

  return (
    <Page>
      <Wordmark subtitle="Coin control" network={network} />
      <View style={styles.heading}>
        <Eyebrow>Bitcoin {network}</Eyebrow>
        <Text style={[styles.title, { color: colors.foreground }]}>UTXOs</Text>
        {session && utxoRows.length > 0 ? (
          <Text style={[styles.summary, { color: colors.mutedForeground }]}>
            {utxoRows.length} output{utxoRows.length === 1 ? '' : 's'} · {formatBalance(totalSats, balanceDisplayUnit, coin)} total
          </Text>
        ) : null}
      </View>

      {!session ? (
        <Panel style={styles.emptyPanel}>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Locked</Text>
          <Text style={[styles.emptyCopy, { color: colors.mutedForeground }]}>
            Unlock the wallet to list spendable outputs from your Mempool backend.
          </Text>
        </Panel>
      ) : initialLoad ? (
        <Panel style={styles.emptyPanel}>
          <Text style={[styles.emptyCopy, { color: colors.mutedForeground }]}>Loading UTXOs…</Text>
        </Panel>
      ) : error && utxoRows.length === 0 ? (
        <Panel style={styles.emptyPanel}>
          <Text style={[styles.emptyTitle, { color: colors.destructive }]}>{error}</Text>
          <ActionButton title="Retry" icon="refresh-cw" tone="secondary" onPress={() => void refresh({ force: true })} />
        </Panel>
      ) : utxoRows.length === 0 ? (
        <Panel style={styles.emptyPanel}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}>
            <Feather name="layers" size={21} color={colors.mutedForeground} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No UTXOs yet</Text>
          <Text style={[styles.emptyCopy, { color: colors.mutedForeground }]}>
            Fund a receive address, then refresh on Wallet or tap Reload below.
          </Text>
        </Panel>
      ) : (
        <View style={styles.list}>
          {sortedRows.map((row) => (
            <UtxoRow
              key={`${row.txid}:${row.vout}`}
              row={row}
              coin={coin}
              unit={balanceDisplayUnit}
              colors={colors}
              onCopied={showCopied}
            />
          ))}
        </View>
      )}

      {session ? (
        <ActionButton
          title={chainRefreshing ? 'Reloading…' : 'Reload UTXOs'}
          icon="refresh-cw"
          tone="quiet"
          onPress={() => void refresh({ force: true })}
          disabled={chainRefreshing}
        />
      ) : null}

      {toast ? (
        <Panel style={[styles.toastPanel, { borderColor: colors.border, backgroundColor: colors.secondary }]}>
          <Feather name="clipboard" size={16} color={colors.foreground} />
          <Text style={[styles.toast, { color: colors.foreground }]}>{toast}</Text>
        </Panel>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 7, marginTop: 12 },
  title: { fontSize: 29, fontWeight: '700', letterSpacing: -0.7 },
  summary: { fontSize: 13, lineHeight: 20 },
  list: { gap: 10, marginTop: 4 },
  emptyPanel: {
    alignItems: 'center',
    paddingVertical: 30,
    paddingHorizontal: 22,
    marginTop: 6,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 17, fontWeight: '700', marginTop: 3 },
  emptyCopy: { fontSize: 13, lineHeight: 20, textAlign: 'center' },
  pendingPanel: { borderWidth: 1, borderStyle: 'dashed' as const },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  amount: { fontSize: 18, fontWeight: '700', flex: 1 },
  statusChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  metaLabel: { fontSize: 10, letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 10 },
  metaValue: { fontSize: 13, lineHeight: 19, marginTop: 2 },
  mono: { fontSize: 11, lineHeight: 17, marginTop: 2, fontVariant: ['tabular-nums'] },
  metaFoot: { fontSize: 11, lineHeight: 17, marginTop: 8 },
  copyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  copyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  copyLabel: { fontSize: 12, fontWeight: '600' },
  toastPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  toast: { fontSize: 13, lineHeight: 18, flex: 1, fontWeight: '600' },
});