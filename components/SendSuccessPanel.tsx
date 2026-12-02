import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Feather } from '@expo/vector-icons';
import { ActionButton, Eyebrow, Panel } from '@/components/WalletUI';
import { useColors } from '@/hooks/useColors';
import { formatBalance, type BalanceFormatUnit } from '@/services/bitcoin';

export type SendSuccessInfo = {
  txid: string;
  to: string;
  amountSats: number;
  feeSats: number;
  stonewall: boolean;
};

type Props = {
  success: SendSuccessInfo;
  coinLabel: string;
  amountUnit: BalanceFormatUnit;
  onCopyTxid: () => void;
  onViewActivity: () => void;
  onDone: () => void;
};

export function SendSuccessPanel({
  success,
  coinLabel,
  amountUnit,
  onCopyTxid,
  onViewActivity,
  onDone,
}: Props) {
  const colors = useColors();
  const formatAmt = (sats: number) => formatBalance(sats, amountUnit, coinLabel);

  return (
    <Panel style={styles.panel}>
      <View style={[styles.iconWrap, { backgroundColor: colors.primary }]}>
        <Feather name="check" size={28} color={colors.primaryForeground} />
      </View>
      <Eyebrow>Broadcast complete</Eyebrow>
      <Text style={[styles.title, { color: colors.foreground }]}>Payment sent</Text>
      <Text style={[styles.copy, { color: colors.mutedForeground }]}>
        Your transaction is in the mempool. Balance and activity update in the background; the first
        confirmation can take about 10 minutes.
      </Text>
      <View style={styles.rows}>
        <Row label="Amount" value={formatAmt(success.amountSats)} colors={colors} />
        <Row label="Network fee" value={formatAmt(success.feeSats)} colors={colors} />
        <Row label="To" value={success.to} colors={colors} mono />
        {success.stonewall ? <Row label="Type" value="Stonewall" colors={colors} /> : null}
        <Row label="Status" value="Pending confirmation" colors={colors} />
      </View>
      <PressableTxid txid={success.txid} colors={colors} onCopy={onCopyTxid} />
      <View style={styles.actions}>
        <ActionButton title="View activity" icon="list" onPress={onViewActivity} />
        <ActionButton title="Copy transaction ID" icon="copy" tone="secondary" onPress={onCopyTxid} />
        <ActionButton title="Done" icon="check-circle" tone="secondary" onPress={onDone} />
      </View>
    </Panel>
  );
}

function PressableTxid({
  txid,
  colors,
  onCopy,
}: {
  txid: string;
  colors: ReturnType<typeof useColors>;
  onCopy: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Copy transaction ID"
      onPress={() => void Clipboard.setStringAsync(txid).then(onCopy)}
      style={[styles.txidBox, { borderColor: colors.border, backgroundColor: colors.secondary }]}
    >
      <Text style={[styles.txidLabel, { color: colors.mutedForeground }]}>Transaction ID (tap to copy)</Text>
      <Text style={[styles.txid, { color: colors.foreground }]} selectable>
        {txid}
      </Text>
    </Pressable>
  );
}

function Row({
  label,
  value,
  colors,
  mono,
}: {
  label: string;
  value: string;
  colors: ReturnType<typeof useColors>;
  mono?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: colors.mutedForeground }]}>{label}</Text>
      <Text style={[styles.value, { color: colors.foreground }, mono ? styles.mono : null]} selectable>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 10 },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: { fontSize: 20, fontWeight: '800' },
  copy: { fontSize: 13, lineHeight: 20 },
  rows: { gap: 10, marginTop: 4 },
  row: { gap: 4 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  value: { fontSize: 14, lineHeight: 20 },
  mono: { fontFamily: 'monospace', fontSize: 12 },
  txidBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 6,
    marginTop: 4,
  },
  txidLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  txid: { fontFamily: 'monospace', fontSize: 12, lineHeight: 18 },
  actions: { gap: 10, marginTop: 8 },
});