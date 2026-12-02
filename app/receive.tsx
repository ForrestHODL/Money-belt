import React, { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { ActionButton, BackHeader, Eyebrow, Field, Page, Panel } from '@/components/WalletUI';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import { receivePathLabel, type ReceiveKey } from '@/services/bitcoin';
import { toPaymentUri } from '@/services/paymentUri';
import { getReceiveLabel, setReceiveLabel } from '@/services/receiveLabels';
import {
  advanceReceiveIfFunded,
  bumpActiveReceiveIndex,
  getActiveReceiveKey,
} from '@/services/vault';

export default function ReceiveScreen() {
  const colors = useColors();
  const router = useRouter();
  const { session } = useWallet();
  const [receive, setReceive] = useState<ReceiveKey | null>(null);
  const [addressLabel, setAddressLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);

  const applyReceiveKey = useCallback(
    async (wallet: NonNullable<typeof session>) => {
      const key = await getActiveReceiveKey(wallet);
      setReceive(key);
      const saved = await getReceiveLabel(wallet.network, key.receiveIndex);
      setAddressLabel(saved);
      return key;
    },
    [],
  );

  const loadAddress = useCallback(async () => {
    if (!session) return;
    setError(null);
    setLoading(true);
    try {
      await applyReceiveKey(session);
    } catch (err) {
      setReceive(null);
      setError(err instanceof Error ? err.message : 'Could not load receive address.');
    } finally {
      setLoading(false);
    }
    void (async () => {
      try {
        const advanced = await advanceReceiveIfFunded(session);
        if (!advanced) return;
        await applyReceiveKey(session);
      } catch {
        // Offline or backend unavailable  -  keep the locally saved receive index.
      }
    })();
  }, [applyReceiveKey, session]);

  useFocusEffect(
    useCallback(() => {
      void loadAddress();
    }, [loadAddress]),
  );

  async function saveLabel(text: string) {
    if (!session || !receive) return;
    setAddressLabel(text);
    await setReceiveLabel(session.network, receive.receiveIndex, text);
  }

  async function nextAddress() {
    if (!session || advancing) return;
    setAdvancing(true);
    setError(null);
    try {
      await bumpActiveReceiveIndex(session.network);
      await applyReceiveKey(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not advance receive address.');
    } finally {
      setAdvancing(false);
    }
  }

  if (!session) {
    return (
      <Page>
        <BackHeader title="Receive bitcoin" onBack={() => router.back()} />
        <Panel style={styles.panel}>
          <Text style={[styles.title, { color: colors.foreground }]}>Wallet is locked</Text>
          <Text style={[styles.copy, { color: colors.mutedForeground }]}>
            Unlock before your receive address is shown.
          </Text>
        </Panel>
      </Page>
    );
  }

  if (loading || !receive) {
    return (
      <Page>
        <BackHeader title="Receive bitcoin" onBack={() => router.back()} />
        <Panel style={styles.panel}>
          <ActivityIndicator color={colors.primary} />
          <Text style={[styles.copy, { color: colors.mutedForeground }]}>Loading receive address…</Text>
          {error ? <Text style={[styles.copy, { color: colors.destructive }]}>{error}</Text> : null}
        </Panel>
      </Page>
    );
  }

  const paymentUri = toPaymentUri(receive.address);
  const labelLine = addressLabel.trim() ? addressLabel.trim() : `Index ${receive.receiveIndex}`;

  return (
    <Page>
      <BackHeader title="Receive bitcoin" onBack={() => router.back()} />
      <Panel style={styles.panel}>
        <Eyebrow>{labelLine}</Eyebrow>
        <Text style={[styles.title, { color: colors.foreground }]}>{session.network} receive</Text>
        <Field
          label="Label"
          value={addressLabel}
          onChangeText={(text) => void saveLabel(text)}
          placeholder="Add label"
        />
        <View style={styles.qrWrap}>
          <QRCode value={paymentUri} size={220} backgroundColor="#ffffff" color="#2B2B2B" />
        </View>
        <Text style={[styles.address, { color: colors.foreground }]} selectable>
          {receive.address}
        </Text>
        <Text style={[styles.path, { color: colors.mutedForeground }]} selectable>
          {receivePathLabel(session.network, receive.receiveIndex)}
        </Text>
      </Panel>
      <ActionButton
        title="Copy address"
        icon="copy"
        onPress={() => void Clipboard.setStringAsync(receive.address)}
      />
      <ActionButton
        title={advancing ? 'Loading next…' : 'Next address'}
        icon="arrow-right"
        tone="secondary"
        onPress={() => void nextAddress()}
        disabled={advancing}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  panel: {
    alignItems: 'stretch',
    paddingVertical: 24,
    paddingHorizontal: 20,
    marginTop: 12,
    gap: 12,
  },
  qrWrap: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 16,
    alignSelf: 'center',
  },
  title: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  copy: { fontSize: 13, lineHeight: 20, textAlign: 'center' },
  path: { fontSize: 11, lineHeight: 16, textAlign: 'center' },
  address: { fontSize: 15, lineHeight: 22, textAlign: 'center', fontWeight: '600' },
});
