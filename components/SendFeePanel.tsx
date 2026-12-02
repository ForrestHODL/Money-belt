import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Eyebrow, Field } from '@/components/WalletUI';
import { useColors } from '@/hooks/useColors';
import {
  fetchFeeEnvironment,
  previewSendFee,
  type DerivedWallet,
  type FeeEnvironment,
  type FeeEstimateBucket,
  type TaggedUtxo,
  type WalletScanBounds,
} from '@/services/bitcoin';
import type { BitcoinNetwork } from '@/services/network';

type Props = {
  network: BitcoinNetwork;
  session: DerivedWallet | null;
  amountSats: number | null;
  feeRateSatPerVbyte: number;
  onFeeRateChange: (rate: number) => void;
  selectedUtxos: TaggedUtxo[];
  scanBounds: WalletScanBounds;
  stonewall?: boolean;
  disabled?: boolean;
};

export function SendFeePanel({
  network,
  session,
  amountSats,
  feeRateSatPerVbyte,
  onFeeRateChange,
  selectedUtxos,
  scanBounds,
  stonewall = false,
  disabled,
}: Props) {
  const colors = useColors();
  const [env, setEnv] = useState<FeeEnvironment | null>(null);
  const [loading, setLoading] = useState(false);
  const [customRate, setCustomRate] = useState(String(feeRateSatPerVbyte));
  const [previewFee, setPreviewFee] = useState<number | null>(null);
  const [activePreset, setActivePreset] = useState<FeeEstimateBucket['id'] | 'custom'>('normal');
  const [feeError, setFeeError] = useState<string | null>(null);
  const didApplyDefault = useRef(false);

  async function loadEnvironment(applyDefaultRate: boolean) {
    setLoading(true);
    setFeeError(null);
    try {
      const next = await fetchFeeEnvironment(network);
      setEnv(next);
      if (applyDefaultRate && !didApplyDefault.current) {
        const normal = next.buckets.find((b) => b.id === 'normal');
        if (normal) {
          onFeeRateChange(normal.satPerVByte);
          setCustomRate(String(normal.satPerVByte));
          setActivePreset('normal');
        }
        didApplyDefault.current = true;
      }
    } catch (error) {
      setEnv(null);
      setFeeError(error instanceof Error ? error.message : 'Could not load fee estimates.');
    } finally {
      setLoading(false);
    }
  }

  function refreshFees() {
    void loadEnvironment(false);
  }

  useEffect(() => {
    didApplyDefault.current = false;
    void loadEnvironment(true);
  }, [network]);

  useEffect(() => {
    setCustomRate(String(feeRateSatPerVbyte));
  }, [feeRateSatPerVbyte]);

  useEffect(() => {
    if (!session || amountSats == null || amountSats <= 0) {
      setPreviewFee(null);
      return;
    }
    let cancelled = false;
    void previewSendFee({
      wallet: session,
      scanBounds,
      amountSats,
      feeRateSatPerVbyte,
      selectedUtxos: selectedUtxos.length > 0 ? selectedUtxos : undefined,
      stonewall,
    }).then((result) => {
      if (!cancelled) setPreviewFee(result?.feeSats ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [session, amountSats, feeRateSatPerVbyte, selectedUtxos, scanBounds, stonewall]);

  function pickPreset(bucket: FeeEstimateBucket) {
    setActivePreset(bucket.id);
    onFeeRateChange(bucket.satPerVByte);
    setCustomRate(String(bucket.satPerVByte));
  }

  function applyCustomRate(text: string) {
    const digits = text.replace(/\D/g, '');
    setCustomRate(digits);
    if (!digits) return;
    const rate = Number(digits);
    if (rate >= 1) {
      setActivePreset('custom');
      onFeeRateChange(rate);
    }
  }

  return (
    <View style={styles.wrap}>
      <Eyebrow>Network fee</Eyebrow>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: colors.foreground }]}>Fee rate</Text>
        <ActionButton
          title={loading ? '…' : 'Refresh fees'}
          icon="refresh-cw"
          tone="secondary"
          onPress={refreshFees}
          disabled={disabled || loading}
        />
      </View>
      {!env && !loading ? (
        <Text style={[styles.summary, { color: colors.mutedForeground }]}>
          {feeError ?? 'Could not load fee estimates from your backend.'}
        </Text>
      ) : null}
      <View style={styles.chipRow}>
        {(env?.buckets ?? []).map((bucket) => {
          const selected = activePreset === bucket.id;
          return (
            <Pressable
              key={bucket.id}
              disabled={disabled}
              onPress={() => pickPreset(bucket)}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? colors.primary : colors.secondary,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text
                style={{
                  color: selected ? colors.primaryForeground : colors.foreground,
                  fontWeight: '700',
                  fontSize: 12,
                }}
              >
                {bucket.label}
              </Text>
              <Text
                style={{
                  color: selected ? colors.primaryForeground : colors.mutedForeground,
                  fontSize: 10,
                  marginTop: 2,
                }}
              >
                {bucket.satPerVByte} sat/vB
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Field
        label="Custom sat/vB"
        value={customRate}
        onChangeText={applyCustomRate}
        keyboardType="number-pad"
        placeholder=""
      />
      <Text style={[styles.preview, { color: colors.foreground }]}>
        Using {feeRateSatPerVbyte} sat/vB
        {previewFee != null ? ` · estimated fee ${previewFee.toLocaleString('en-US')} sats` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 15, fontWeight: '700', flex: 1 },
  summary: { fontSize: 12, lineHeight: 18 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
    minWidth: 88,
    alignItems: 'center',
  },
  preview: { fontSize: 13, fontWeight: '600' },
});
