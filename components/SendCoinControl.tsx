import React from 'react';
import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Eyebrow, Panel } from '@/components/WalletUI';
import { useColors } from '@/hooks/useColors';
import {
  formatBalance,
  isTxConfirmed,
  utxoOutpointKey,
  type WalletUtxoRow,
} from '@/services/bitcoin';
import type { BalanceFormatUnit } from '@/services/bitcoin';

type Props = {
  rows: WalletUtxoRow[];
  loading: boolean;
  selectedKeys: Set<string>;
  coinLabel: string;
  amountUnit: BalanceFormatUnit;
  onToggle: (key: string) => void;
  onSelectAllConfirmed: () => void;
  onClear: () => void;
  disabled?: boolean;
};

function CoinRow({
  row,
  selected,
  coinLabel,
  amountUnit,
  disabled,
  onToggle,
}: {
  row: WalletUtxoRow;
  selected: boolean;
  coinLabel: string;
  amountUnit: BalanceFormatUnit;
  disabled?: boolean;
  onToggle: () => void;
}) {
  const colors = useColors();
  const confirmed = isTxConfirmed(row.status);

  return (
    <Pressable
      disabled={disabled}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.coinRow,
        {
          borderColor: colors.border,
          backgroundColor: selected ? colors.secondary : colors.card,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.checkbox,
          {
            borderColor: colors.border,
            backgroundColor: selected ? colors.primary : colors.background,
          },
        ]}
      >
        {selected ? <Feather name="check" size={14} color={colors.primaryForeground} /> : null}
      </View>
      <View style={styles.coinBody}>
        {row.label ? (
          <Text style={[styles.coinLabel, { color: colors.mutedForeground }]} numberOfLines={1}>
            {row.label}
          </Text>
        ) : null}
        <View style={styles.coinTop}>
          <Text style={[styles.coinAmount, { color: colors.foreground }]}>
            {formatBalance(row.value, amountUnit, coinLabel)}
            {!confirmed ? (
              <Text style={{ color: colors.mutedForeground, fontWeight: '600' }}> (unconfirmed)</Text>
            ) : null}
          </Text>
          {confirmed ? (
            <Text style={[styles.coinStatus, { color: colors.primary }]}>Confirmed</Text>
          ) : null}
        </View>
        <Text style={[styles.coinMeta, { color: colors.mutedForeground }]} numberOfLines={1}>
          {row.txid.slice(0, 10)}…:{row.vout} · {row.derivationPath}
        </Text>
      </View>
    </Pressable>
  );
}

export function SendCoinControl({
  rows,
  loading,
  selectedKeys,
  coinLabel,
  amountUnit,
  onToggle,
  onSelectAllConfirmed,
  onClear,
  disabled,
}: Props) {
  const colors = useColors();
  const usingCoinControl = selectedKeys.size > 0;
  const selectedTotal = rows
    .filter((row) => selectedKeys.has(utxoOutpointKey(row)))
    .reduce((sum, row) => sum + row.value, 0);

  return (
    <View style={styles.wrap}>
      <Eyebrow>Coin control</Eyebrow>
      <Text style={[styles.hint, { color: colors.mutedForeground }]}>
        {usingCoinControl
          ? 'Send uses only the outputs you select below.'
          : 'Leave all unchecked to pick coins automatically. Tap outputs to choose inputs.'}
      </Text>
      <View style={styles.toolbar}>
        <ActionButton
          title="All confirmed"
          icon="check-square"
          tone="quiet"
          onPress={onSelectAllConfirmed}
          disabled={disabled || loading || rows.length === 0}
        />
        <ActionButton
          title="Clear"
          icon="x"
          tone="quiet"
          onPress={onClear}
          disabled={disabled || selectedKeys.size === 0}
        />
      </View>
      {loading ? (
        <Panel style={styles.empty}>
          <Text style={{ color: colors.mutedForeground }}>Loading outputs…</Text>
        </Panel>
      ) : rows.length === 0 ? (
        <Panel style={styles.empty}>
          <Text style={{ color: colors.mutedForeground }}>No UTXOs loaded. Refresh on Wallet first.</Text>
        </Panel>
      ) : (
        <View style={styles.list}>
          {rows.map((row) => {
            const key = utxoOutpointKey(row);
            return (
              <CoinRow
                key={key}
                row={row}
                selected={selectedKeys.has(key)}
                coinLabel={coinLabel}
                amountUnit={amountUnit}
                disabled={disabled}
                onToggle={() => onToggle(key)}
              />
            );
          })}
        </View>
      )}
      {usingCoinControl ? (
        <Text style={[styles.total, { color: colors.foreground }]}>
          Selected {selectedKeys.size} output{selectedKeys.size === 1 ? '' : 's'} ·{' '}
          {formatBalance(selectedTotal, amountUnit, coinLabel)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  hint: { fontSize: 12, lineHeight: 18 },
  toolbar: { flexDirection: 'row', gap: 8 },
  list: { gap: 8 },
  coinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinBody: { flex: 1, gap: 4 },
  coinLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  coinTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  coinAmount: { fontSize: 15, fontWeight: '700' },
  coinStatus: { fontSize: 11, fontWeight: '600' },
  coinMeta: { fontSize: 11, lineHeight: 16 },
  total: { fontSize: 13, fontWeight: '600' },
  empty: { padding: 14 },
});
