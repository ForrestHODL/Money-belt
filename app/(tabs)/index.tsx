import React, { useCallback } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BetaDisclaimerPanel } from '@/components/BetaDisclaimerPanel';
import { MainnetBackendBanner } from '@/components/MainnetBackendBanner';
import { IS_BETA_BUILD } from '@/constants/buildInfo';
import { ActionButton, Eyebrow, Page, Panel, Wordmark } from '@/components/WalletUI';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import { formatBalance } from '@/services/bitcoin';
import { networkCoinLabel } from '@/services/network';
export default function WalletHomeScreen() {
  const colors = useColors();
  const router = useRouter();
  const {
    session,
    balanceSats,
    pendingBalanceSats,
    error,
    refresh,
    chainTipHeight,
    balanceDisplayUnit,
    setBalanceDisplayUnit,
  } = useWallet();
  const coin = networkCoinLabel(session?.network ?? 'mainnet');

  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      void refresh();
    }, [session, refresh]),
  );

  function toggleBalanceUnit() {
    const next = balanceDisplayUnit === 'btc' ? 'sats' : 'btc';
    void setBalanceDisplayUnit(next);
  }

  if (!session) {
    return null;
  }

  return (
    <Page>
      <Wordmark subtitle="Unlocked session" network={session.network} />
      {IS_BETA_BUILD ? <BetaDisclaimerPanel /> : null}
      <MainnetBackendBanner />
      <Panel style={styles.heroPanel}>
        <View style={styles.heroTop}>
          <View style={[styles.heroGlyph, { backgroundColor: colors.primary }]}>
            <Feather name="unlock" size={18} color={colors.primaryForeground} />
          </View>
          <Eyebrow>Bitcoin {session.network}</Eyebrow>
        </View>
        <Pressable
          onPress={toggleBalanceUnit}
          style={({ pressed }) => [pressed && styles.balancePressed]}
          accessibilityRole="button"
          accessibilityLabel="Switch balance between bitcoin and satoshis"
        >
          <Text style={[styles.heroTitle, { color: colors.foreground }]}>
            {balanceSats == null ? '…' : formatBalance(balanceSats, balanceDisplayUnit, coin)}
          </Text>
        </Pressable>
        {pendingBalanceSats != null && pendingBalanceSats !== 0 ? (
          <Pressable onPress={toggleBalanceUnit}>
            <Text style={[styles.heroCopy, { color: colors.primary }]}>
              {formatBalance(pendingBalanceSats, balanceDisplayUnit, coin)} pending confirmation
            </Text>
          </Pressable>
        ) : null}
        {chainTipHeight != null ? (
          <Text style={[styles.heroCopy, { color: colors.mutedForeground }]}>
            Chain tip height {chainTipHeight.toLocaleString('en-US')}
          </Text>
        ) : null}
        <Text style={[styles.heroCopy, { color: colors.mutedForeground }]} selectable>
          Master fingerprint {session.masterFingerprint}
        </Text>
        {error ? (
          <Text style={[styles.heroCopy, { color: colors.destructive }]}>{error}</Text>
        ) : null}
      </Panel>
      <View style={styles.quickActions}>
        <ActionButton title="Receive" icon="arrow-down-left" tone="secondary" onPress={() => router.push('/receive')} />
        <ActionButton title="Send" icon="arrow-up-right" tone="secondary" onPress={() => router.push('/send')} />
      </View>
      <ActionButton title="Refresh now" icon="refresh-cw" tone="quiet" onPress={() => void refresh()} />
    </Page>
  );
}

const styles = StyleSheet.create({
  heroPanel: { padding: 20, gap: 14 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroGlyph: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 27, fontWeight: '700', letterSpacing: -0.7 },
  balancePressed: { opacity: 0.75 },
  heroCopy: { fontSize: 13, lineHeight: 20 },
  quickActions: { flexDirection: 'row', gap: 10 },
});
