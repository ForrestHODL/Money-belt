import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionButton, Eyebrow, Wordmark } from '@/components/WalletUI';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import { prepareTorAfterUnlock } from '@/services/torStartup';
import { syncMempoolAfterUnlock } from '@/services/walletBootSync';

export default function WalletBootScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session, refresh, completeBootSync } = useWallet();
  const [status, setStatus] = useState('Preparing wallet…');
  const [errorLine, setErrorLine] = useState<string | null>(null);
  const entered = useRef(false);

  function openWallet() {
    if (entered.current) return;
    entered.current = true;
    completeBootSync();
    router.replace('/(tabs)');
  }

  useEffect(() => {
    if (!session) {
      router.replace('/');
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        await prepareTorAfterUnlock((message) => {
          if (!cancelled) setStatus(message);
        });
      } catch (err) {
        if (!cancelled) {
          setErrorLine(
            err instanceof Error ? err.message : 'Tor could not start. HTTPS backends still work.',
          );
          setStatus('Tor failed. Trying Mempool on clearnet…');
        }
      }

      if (cancelled) return;

      const sync = await syncMempoolAfterUnlock((message) => {
        if (!cancelled) setStatus(message);
      }, refresh);

      if (!cancelled && !sync.ok && sync.error) {
        setErrorLine(sync.error);
      }

      if (!cancelled) {
        openWallet();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [completeBootSync, refresh, router, session]);

  const network = session?.network ?? 'mainnet';

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: Math.max(insets.top, 14),
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <View style={styles.content}>
        <Wordmark subtitle="Securing session" network={network} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Eyebrow>Please wait</Eyebrow>
          <Text style={[styles.title, { color: colors.foreground }]}>Network setup</Text>
          <Text style={[styles.copy, { color: colors.mutedForeground }]}>{status}</Text>
          {errorLine ? (
            <Text style={[styles.copy, { color: colors.destructive }]}>{errorLine}</Text>
          ) : null}
          <Text style={[styles.hint, { color: colors.mutedForeground }]}>
            Mempool is tested on every unlock so balance and send work as soon as the wallet opens.
          </Text>
          <View style={styles.offline}>
            <ActionButton
              title="Skip sync and open wallet"
              icon="wifi-off"
              tone="secondary"
              onPress={openWallet}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 20, gap: 28 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingBottom: 80 },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
  copy: { fontSize: 14, lineHeight: 21, textAlign: 'center', maxWidth: 320 },
  hint: { fontSize: 12, lineHeight: 18, textAlign: 'center', maxWidth: 300, marginTop: 8 },
  offline: { alignSelf: 'stretch', marginTop: 16 },
});