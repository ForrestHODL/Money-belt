import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionButton, Eyebrow, Wordmark } from '@/components/WalletUI';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import { prepareTorAfterUnlock } from '@/services/torStartup';

export default function WalletBootScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { session } = useWallet();
  const [status, setStatus] = useState('Preparing wallet…');
  const [errorLine, setErrorLine] = useState<string | null>(null);
  const entered = useRef(false);

  function openWallet() {
    if (entered.current) return;
    entered.current = true;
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
          setStatus('Opening wallet without Tor…');
          await new Promise((resolve) => setTimeout(resolve, 1200));
        }
      }
      if (!cancelled) {
        openWallet();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router, session]);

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
            Offline setup skips Tor. A .onion Mempool URL starts it. You can open the wallet either way.
          </Text>
          <View style={styles.offline}>
            <ActionButton title="Continue offline" icon="wifi-off" tone="secondary" onPress={openWallet} />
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
