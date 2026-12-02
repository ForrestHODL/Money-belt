import React, { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';
import { type Href, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { ActionButton, Eyebrow, Panel, SecurityRow } from '@/components/WalletUI';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import type { BitcoinNetwork } from '@/services/network';
import { scanForPivApplet, type PivScanResult } from '@/services/yubikeyPiv';
import { isAndroid, MAX_APP_PIN_FAILURES, strongBoxStatus } from '@/services/vault';

type Props = {
  network: BitcoinNetwork;
};

export function SecuritySettingsSection({ network }: Props) {
  const colors = useColors();
  const router = useRouter();
  const { vault, session, lockToCalculator, wipeLocal } = useWallet();
  const [scan, setScan] = useState<PivScanResult | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const box = isAndroid()
    ? (() => {
        try {
          return strongBoxStatus();
        } catch {
          return null;
        }
      })()
    : null;

  async function checkYubiKey() {
    setIsScanning(true);
    try {
      setScan(await scanForPivApplet());
    } catch {
      setScan({
        status: 'scan-error',
        message: 'The NFC scan did not complete. Move the key and try again.',
      });
    } finally {
      setIsScanning(false);
    }
  }

  function confirmLockWallet() {
    Alert.alert(
      'Lock wallet?',
      'Your session will end and the app will show the calculator again. Enter your PIN to unlock.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Lock', onPress: lockToCalculator },
      ],
    );
  }

  async function confirmWipeVault() {
    Alert.alert(
      'Wipe local vault?',
      'This removes the wrapped seed from this phone. The wallet can only be used again after full setup on this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Wipe',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await wipeLocal();
                router.replace('/setup');
              } catch (error) {
                Alert.alert(
                  'Cannot wipe',
                  error instanceof Error ? error.message : 'Unlock the wallet first.',
                );
              }
            })();
          },
        },
      ],
    );
  }

  return (
    <View style={styles.root}>
      <Text style={[styles.statusLine, { color: colors.foreground }]}>
        {session ? 'Session unlocked' : vault ? 'Vault locked' : 'Not enrolled'}
      </Text>
      <Text style={[styles.copy, { color: colors.mutedForeground }]}>
        Seed material is wrapped with your app PIN, a StrongBox AES key, and YubiKey PIV RSA. This app does not
        generate a seed.
      </Text>

      <Panel style={styles.statusPanel}>
        <View style={styles.statusHeading}>
          <View style={[styles.statusIcon, { backgroundColor: colors.accent }]}>
            <Feather name="shield" size={18} color={colors.primary} />
          </View>
          <View style={styles.flexOne}>
            <Text style={[styles.panelTitle, { color: colors.foreground }]}>
              {vault ? `${network} vault enrolled` : 'No vault'}
            </Text>
            <Text style={[styles.panelCopy, { color: colors.mutedForeground }]}>
              Chain data from your Mempool backend under Network (Tor for .onion · mainnet).
            </Text>
          </View>
        </View>
        <SecurityRow icon="hash" title="App PIN" detail="Unlock, send, and vault wipe" state={vault ? 'Enrolled' : 'Required'} />
        {vault ? (
          <Text style={[styles.copy, { color: colors.mutedForeground }]}>
            {MAX_APP_PIN_FAILURES} wrong app PINs (unlock or send) wipe the local vault. Your phrase is not on the phone
            afterward.
          </Text>
        ) : null}
        <SecurityRow
          icon="smartphone"
          title="Android StrongBox"
          detail="Hardware AES wrapping key"
          state={box?.strongBoxKey ? `Proven ${box.securityLevelName || 'STRONGBOX'}` : 'Not proven'}
        />
        <SecurityRow
          icon="key"
          title="YubiKey 5 NFC"
          detail="PIV retired slot 82"
          state={vault ? 'Bound' : scan?.status === 'piv-found' ? 'PIV found' : 'Not bound'}
        />
      </Panel>

      <Panel style={styles.keyScanPanel}>
        <Eyebrow>Hardware check</Eyebrow>
        <Text style={[styles.panelTitle, { color: colors.foreground }]}>Scan for a PIV key</Text>
        <ActionButton
          title={isScanning ? 'Hold key near phone…' : 'Scan YubiKey 5 NFC'}
          icon={isScanning ? undefined : 'radio'}
          onPress={() => void checkYubiKey()}
          disabled={isScanning || Platform.OS !== 'android'}
          testID="scan-yubikey"
        />
        {scan ? (
          <Text style={[styles.scanMessage, { color: colors.foreground }]}>{scan.message}</Text>
        ) : null}
      </Panel>

      {!vault ? (
        <ActionButton title="Import phrase" icon="arrow-up-right" onPress={() => router.push('/setup')} />
      ) : session ? (
        <ActionButton title="Lock wallet" icon="lock" tone="secondary" onPress={confirmLockWallet} />
      ) : (
        <ActionButton title="Unlock" icon="unlock" onPress={() => router.push('/unlock' as Href)} />
      )}
      {session ? (
        <ActionButton
          title="Wipe local vault"
          icon="trash-2"
          tone="secondary"
          onPress={() => void confirmWipeVault()}
        />
      ) : vault ? (
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          Unlock to wipe the local vault from this phone.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  statusLine: { fontSize: 15, fontWeight: '700' },
  copy: { fontSize: 13, lineHeight: 20 },
  statusPanel: { paddingHorizontal: 16, paddingVertical: 18, gap: 0 },
  keyScanPanel: { gap: 10 },
  statusHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 5,
  },
  statusIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: { flex: 1 },
  panelTitle: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
  panelCopy: { fontSize: 12, lineHeight: 18, marginTop: 5 },
  scanMessage: { fontSize: 11, lineHeight: 17 },
});
