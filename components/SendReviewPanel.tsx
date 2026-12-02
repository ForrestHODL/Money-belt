import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton, Eyebrow, Panel } from '@/components/WalletUI';
import { useColors } from '@/hooks/useColors';
import { formatBalance, type BalanceFormatUnit } from '@/services/bitcoin';
import type { SendReviewSnapshot } from '@/services/sendValidation';

type Props = {
  review: SendReviewSnapshot;
  coinLabel: string;
  amountUnit: BalanceFormatUnit;
  busy?: boolean;
  busyLabel?: string;
  pinReady?: boolean;
  onConfirm: () => void;
  onBack: () => void;
};

export function SendReviewPanel({
  review,
  coinLabel,
  amountUnit,
  busy,
  busyLabel,
  pinReady = true,
  onConfirm,
  onBack,
}: Props) {
  const colors = useColors();
  const formatAmt = (sats: number) => formatBalance(sats, amountUnit, coinLabel);

  return (
  <Panel>
    <Eyebrow>Confirm send</Eyebrow>
    <Text style={[styles.title, { color: colors.foreground }]}>Review transaction</Text>
    <View style={styles.rows}>
      <Row label="To" value={review.to} colors={colors} mono />
      <Row label="Amount" value={formatAmt(review.amountSats)} colors={colors} />
      <Row label="Network fee" value={`${formatAmt(review.feeSats)} · ${review.feeRateSatPerVbyte} sat/vB`} colors={colors} />
      <Row label="Inputs" value={`${review.inputCount} UTXO${review.inputCount === 1 ? '' : 's'}`} colors={colors} />
      <Row label="RBF" value={review.enableRbf ? 'Enabled' : 'Disabled'} colors={colors} />
      <Row
        label="Payment"
        value={review.stonewall ? 'Stonewall' : 'Efficiency'}
        colors={colors}
      />
      {review.stonewall ? (
        <>
          <Row label="Equal output" value={formatAmt(review.stonewall.decoySats)} colors={colors} />
          <Row label="Equal output address" value={review.stonewall.decoyAddress} colors={colors} mono />
          <Text style={[styles.hint, { color: colors.mutedForeground }]}>
            Two outputs are the same size. One pays the recipient. This one comes back to the wallet, so the
            payment does not look like a simple spend. It is not an extra cost.
          </Text>
        </>
      ) : null}
      {review.changeSats > 0 && review.changeAddress ? (
        <>
          <Row label="Change" value={formatAmt(review.changeSats)} colors={colors} />
          <Row label="Change address" value={review.changeAddress} colors={colors} mono />
          <Text style={[styles.hint, { color: colors.mutedForeground }]}>
            {review.stonewall
              ? 'This leftover is separate from the equal Stonewall output. Both return to internal BIP84 addresses.'
              : 'Change returns to an internal BIP84 address (chain 1), not your shown receive address.'}
          </Text>
        </>
      ) : review.stonewall ? null : (
        <Text style={[styles.hint, { color: colors.mutedForeground }]}>No change output (exact spend or dust folded into fee).</Text>
      )}
    </View>
    <View style={styles.actions}>
      <ActionButton title="Back" icon="arrow-left" tone="secondary" onPress={onBack} disabled={busy} />
      <ActionButton
        title={busy ? (busyLabel ?? 'Signing…') : 'Confirm send'}
        icon="arrow-up-right"
        onPress={onConfirm}
        disabled={busy || !pinReady}
      />
    </View>
  </Panel>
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
      <Text
        style={[styles.value, { color: colors.foreground }, mono ? styles.mono : null]}
        selectable
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '700', marginBottom: 4 },
  rows: { gap: 10, marginTop: 8 },
  row: { gap: 4 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  value: { fontSize: 14, lineHeight: 20 },
  mono: { fontFamily: 'monospace', fontSize: 12 },
  hint: { fontSize: 12, lineHeight: 18, marginTop: 4 },
  actions: { gap: 10, marginTop: 16 },
});