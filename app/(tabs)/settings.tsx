import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Eyebrow, Page, Panel, Wordmark } from '@/components/WalletUI';
import { SettingsExpandableSection } from '@/components/SettingsExpandableSection';
import { NetworkSettingsSection } from '@/components/settings/NetworkSettingsSection';
import { ActivityExportSection } from '@/components/settings/ActivityExportSection';
import { SecuritySettingsSection } from '@/components/settings/SecuritySettingsSection';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import { AmountUnitToggle } from '@/components/AmountUnitToggle';
import { BetaDisclaimerPanel } from '@/components/BetaDisclaimerPanel';
import { IS_BETA_BUILD } from '@/constants/buildInfo';

import { AUTO_LOCK_OPTIONS, UNLOCKED_SESSION_MAX_MS } from '@/services/autoLock';

export default function SettingsScreen() {
  const colors = useColors();
  const {
    session,
    selectedNetwork,
    autoLockOptionId,
    setAutoLockOptionId,
    balanceDisplayUnit,
    setBalanceDisplayUnit,
  } = useWallet();
  const network = session?.network ?? selectedNetwork;
  const [networkOpen, setNetworkOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);

  return (
    <Page>
      <Wordmark subtitle="Preferences" network={network} />
      {IS_BETA_BUILD ? <BetaDisclaimerPanel /> : null}
      <View style={styles.heading}>
        <Eyebrow>Settings</Eyebrow>
        <Text style={[styles.title, { color: colors.foreground }]}>Wallet settings</Text>
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          Bitcoin mainnet only. Network backends, security tools, and auto-lock after you leave the app.
        </Text>
      </View>

      <Panel style={styles.autoLockPanel}>
        <Eyebrow>Display</Eyebrow>
        <Text style={[styles.panelTitle, { color: colors.foreground }]}>Balance unit</Text>
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          Default for the wallet balance, activity, and UTXO list.
        </Text>
        <AmountUnitToggle
          value={balanceDisplayUnit}
          onChange={(unit) => void setBalanceDisplayUnit(unit)}
        />
      </Panel>

      <Panel style={styles.autoLockPanel}>
        <Eyebrow>Auto-lock</Eyebrow>
        <Text style={[styles.panelTitle, { color: colors.foreground }]}>Lock after leaving app</Text>
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          Unlocked sessions end after {UNLOCKED_SESSION_MAX_MS / 60_000} minutes even if you stay in the app (PIN +
          YubiKey required again). When you leave the app or lock the phone, the delay below applies first.
        </Text>
        <View style={styles.chipGrid}>
          {AUTO_LOCK_OPTIONS.map((option) => {
            const selected = autoLockOptionId === option.id;
            return (
              <Pressable
                key={option.id}
                onPress={() => void setAutoLockOptionId(option.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected ? colors.primary : colors.secondary,
                    borderColor: colors.border,
                  },
                ]}
                testID={`auto-lock-${option.id}`}
              >
                <Text
                  style={{
                    color: selected ? colors.primaryForeground : colors.foreground,
                    fontWeight: '700',
                    fontSize: 12,
                  }}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Panel>

      <Panel style={styles.autoLockPanel}>
        <ActivityExportSection />
      </Panel>

      <SettingsExpandableSection
        title="Network"
        subtitle="Mempool backend and Tor"
        icon="globe"
        expanded={networkOpen}
        onToggle={() => setNetworkOpen((v) => !v)}
      >
        <NetworkSettingsSection network={network} />
      </SettingsExpandableSection>

      <SettingsExpandableSection
        title="Security"
        subtitle="Vault, YubiKey, lock and wipe"
        icon="lock"
        expanded={securityOpen}
        onToggle={() => setSecurityOpen((v) => !v)}
      >
        <SecuritySettingsSection network={network} />
      </SettingsExpandableSection>
    </Page>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 8, marginTop: 12, marginBottom: 4 },
  title: { fontSize: 29, fontWeight: '700', letterSpacing: -0.7 },
  copy: { fontSize: 13, lineHeight: 20 },
  autoLockPanel: { gap: 10 },
  panelTitle: { fontSize: 15, fontWeight: '700' },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
});
