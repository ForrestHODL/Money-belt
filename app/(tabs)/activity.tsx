import React, { useCallback, useMemo, useState } from 'react';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Eyebrow, Page, Panel, Wordmark } from '@/components/WalletUI';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import {
  formatBalance,
  isPendingTx,
  netWalletTxSats,
  type BalanceFormatUnit,
  type ChainTx,
  walletTrackedAddresses,
} from '@/services/bitcoin';
import { networkCoinLabel } from '@/services/network';
import { getWalletScanBounds } from '@/services/vault';

function TxRow({
  tx,
  net,
  coin,
  unit,
  colors,
  onCopied,
}: {
  tx: ChainTx;
  net: number;
  coin: string;
  unit: BalanceFormatUnit;
  colors: ReturnType<typeof useColors>;
  onCopied: () => void;
}) {
  const pending = isPendingTx(tx);
  const sign = net >= 0 ? '+' : '-';
  const amountText = formatBalance(Math.abs(net), unit, coin);
  return (
    <Panel style={pending ? [styles.pendingPanel, { borderColor: colors.border }] : undefined}>
      <View style={styles.txTop}>
        <Text style={[styles.txAmount, { color: colors.foreground }]}>
          {sign}
          {amountText}
        </Text>
        <View
          style={[
            styles.statusChip,
            {
              backgroundColor: pending ? colors.secondary : colors.primary,
              borderColor: colors.border,
            },
          ]}
        >
          <Text
            style={{
              color: pending ? colors.foreground : colors.primaryForeground,
              fontSize: 11,
              fontWeight: '700',
            }}
          >
            {pending ? 'Pending' : 'Confirmed'}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Copy transaction ID"
        onPress={() => {
          void Clipboard.setStringAsync(tx.txid).then(onCopied);
        }}
        hitSlop={6}
      >
        <Text style={[styles.txid, { color: colors.mutedForeground }]} selectable>
          {tx.txid}
        </Text>
      </Pressable>
      {!pending && tx.status.block_time ? (
        <Text style={[styles.meta, { color: colors.mutedForeground }]}>
          Block time {new Date(tx.status.block_time * 1000).toLocaleString()}
        </Text>
      ) : pending ? (
        <Text style={[styles.meta, { color: colors.mutedForeground }]}>
          Waiting for confirmation in the mempool
        </Text>
      ) : null}
    </Panel>
  );
}

export default function ActivityScreen() {
  const colors = useColors();
  const { session, vault, txs, selectedNetwork, balanceDisplayUnit, refresh } = useWallet();
  const network = session?.network ?? selectedNetwork;
  const coin = networkCoinLabel(network);
  const [trackedAddresses, setTrackedAddresses] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  function showCopied() {
    setToast('Transaction ID copied');
    setTimeout(() => setToast(null), 2000);
  }

  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      void (async () => {
        const bounds = await getWalletScanBounds(network);
        setTrackedAddresses(await walletTrackedAddresses(session, bounds));
      })();
      void refresh();
    }, [session, network, refresh]),
  );

  const addressSet = useMemo(() => new Set(trackedAddresses), [trackedAddresses]);

  const pendingTxs = useMemo(() => txs.filter(isPendingTx), [txs]);
  const confirmedTxs = useMemo(() => txs.filter((tx) => !isPendingTx(tx)), [txs]);

  return (
    <Page>
      <Wordmark subtitle="Transactions" network={network} />
      <View style={styles.heading}>
        <Eyebrow>Bitcoin {network}</Eyebrow>
        <Text style={[styles.title, { color: colors.foreground }]}>Activity</Text>
      </View>
      {!session ? (
        <Panel style={styles.emptyPanel}>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Locked</Text>
          <Text style={[styles.emptyCopy, { color: colors.mutedForeground }]}>
            Unlock to load history from your Mempool node in Settings → Network.
          </Text>
        </Panel>
      ) : txs.length === 0 ? (
        <Panel style={styles.emptyPanel}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}>
            <Feather name="activity" size={21} color={colors.mutedForeground} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No activity yet</Text>
          <Text style={[styles.emptyCopy, { color: colors.mutedForeground }]}>
            Fund your receive address. Connect your Mempool URL in Settings → Network, then refresh.
          </Text>
        </Panel>
      ) : (
        <>
          {pendingTxs.length > 0 ? (
            <View style={styles.section}>
              <Eyebrow>Pending · {pendingTxs.length}</Eyebrow>
              {pendingTxs.map((tx) => (
                <TxRow
                  key={tx.txid}
                  tx={tx}
                  net={netWalletTxSats(tx, addressSet)}
                  coin={coin}
                  unit={balanceDisplayUnit}
                  colors={colors}
                  onCopied={showCopied}
                />
              ))}
            </View>
          ) : null}
          {confirmedTxs.length > 0 ? (
            <View style={styles.section}>
              <Eyebrow>Confirmed · {confirmedTxs.length}</Eyebrow>
              {confirmedTxs.map((tx) => (
                <TxRow
                  key={tx.txid}
                  tx={tx}
                  net={netWalletTxSats(tx, addressSet)}
                  coin={coin}
                  unit={balanceDisplayUnit}
                  colors={colors}
                  onCopied={showCopied}
                />
              ))}
            </View>
          ) : null}
        </>
      )}
      {toast ? <Text style={[styles.toast, { color: colors.primary }]}>{toast}</Text> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 7, marginTop: 12 },
  title: { fontSize: 29, fontWeight: '700', letterSpacing: -0.7 },
  section: { gap: 10, marginTop: 8 },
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
  txTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  txAmount: { fontSize: 17, fontWeight: '700', flex: 1 },
  statusChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  txid: { fontSize: 11, lineHeight: 17, marginTop: 8 },
  meta: { fontSize: 11, lineHeight: 17, marginTop: 4 },
  toast: { fontSize: 12, textAlign: 'center', marginTop: 8 },
});
