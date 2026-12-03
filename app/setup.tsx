import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ActionButton,
  BackHeader,
  Eyebrow,
  Field,
  Page,
  Panel,
  SecurityRow,
} from '@/components/WalletUI';
import { MempoolBackendPanel } from '@/components/MempoolBackendPanel';
import { APP_NETWORK } from '@/services/network';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import {
  completeChecksumWord,
  normalizeWords,
  parseImportPhrase,
  validFinalWords,
} from '@/services/mnemonic';
import { masterFingerprintHex } from '@/services/bitcoin';
import type { BitcoinNetwork } from '@/services/network';
import { enrollVault, isAndroid, isLikelyEmulator, probeStrongBox, strongBoxStatus } from '@/services/vault';
import type { StrongBoxStatus } from '@/modules/strongbox-vault';

type SetupStepId = 'strongbox' | 'pin' | 'mempool' | 'phrase' | 'yubikey';

function setupSteps(_network: BitcoinNetwork, skipPinStep: boolean): SetupStepId[] {
  if (skipPinStep) {
    return ['strongbox', 'mempool', 'phrase', 'yubikey'];
  }
  return ['strongbox', 'pin', 'mempool', 'phrase', 'yubikey'];
}

function stepTitle(id: SetupStepId): string {
  switch (id) {
    case 'strongbox':
      return 'Confirm StrongBox';
    case 'pin':
      return 'Choose an app PIN';
    case 'mempool':
      return 'Connect Mempool';
    case 'phrase':
      return 'Import 12 or 24 words';
    case 'yubikey':
      return 'Bind the YubiKey';
  }
}

export default function SetupScreen() {
  const colors = useColors();
  const router = useRouter();
  const { vault, setSession, selectedNetwork, setSelectedNetwork, enrollmentPin, setEnrollmentPin } = useWallet();
  const [step, setStep] = useState(0);
  const [appPin, setAppPin] = useState(enrollmentPin ?? '');
  const [appPinConfirm, setAppPinConfirm] = useState(enrollmentPin ?? '');
  const [pivPin, setPivPin] = useState('');
  const [phrase, setPhrase] = useState('');
  const [checksumWord, setChecksumWord] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [box, setBox] = useState<StrongBoxStatus | null>(null);
  const [boxError, setBoxError] = useState<string | null>(null);
  const [boxOk, setBoxOk] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const emulator = isLikelyEmulator();
  const importNetwork: BitcoinNetwork = APP_NETWORK;

  const steps = useMemo(
    () => setupSteps(importNetwork, Boolean(enrollmentPin)),
    [importNetwork, enrollmentPin],
  );
  const currentStepId = steps[step] ?? 'strongbox';

  const words = useMemo(() => normalizeWords(phrase), [phrase]);
  const checksumOptions = useMemo(() => {
    if (words.length !== 11 && words.length !== 23) return [];
    try {
      return validFinalWords(words);
    } catch {
      return [];
    }
  }, [words]);

  const importResult = useMemo(() => {
    const ready =
      words.length === 12 ||
      words.length === 24 ||
      ((words.length === 11 || words.length === 23) && Boolean(checksumWord));
    if (!ready) return { mnemonic: null as string | null, error: null as string | null };
    try {
      return { mnemonic: parseImportPhrase(phrase, checksumWord ?? undefined), error: null };
    } catch (error) {
      return {
        mnemonic: null,
        error: error instanceof Error ? error.message : 'Phrase is not a valid BIP39 mnemonic.',
      };
    }
  }, [phrase, words, checksumWord]);
  const importedMnemonic = importResult.mnemonic;
  const phraseError = importResult.error;

  const fingerprint = useMemo(() => {
    if (!importedMnemonic) return null;
    try {
      return masterFingerprintHex(importedMnemonic);
    } catch {
      return null;
    }
  }, [importedMnemonic]);

  function fillChecksum() {
    try {
      const last = completeChecksumWord(words);
      setPhrase(`${words.join(' ')} ${last}`);
      setChecksumWord(null);
    } catch (error) {
      Alert.alert(
        'Checksum failed',
        error instanceof Error ? error.message : 'Could not complete the checksum word.',
      );
    }
  }

  async function verifyStrongBox() {
    if (probing) return;
    setProbing(true);
    setBoxError(null);
    setBoxOk(null);
    try {
      if (!isAndroid()) {
        throw new Error('StrongBox can only be verified in the Android APK.');
      }
      const status = await probeStrongBox();
      setBox(status);
      const summary =
        `Created an AES-256-GCM wrapping key at Keystore level ${status.securityLevelName || 'STRONGBOX'}. ` +
        'Encrypt/decrypt round-trip matched. TEE-only keys are rejected.';
      setBoxOk(summary);
      Alert.alert('StrongBox verified', summary);
    } catch (error) {
      setBox(null);
      const detail = error instanceof Error ? error.message : 'StrongBox probe failed.';
      setBoxError(detail);
      Alert.alert('StrongBox failed', detail);
    } finally {
      setProbing(false);
    }
  }

  useEffect(() => {
    if (!isAndroid()) return;
    try {
      setBox(strongBoxStatus());
    } catch (error) {
      setBoxError(error instanceof Error ? error.message : 'StrongBox module did not load.');
    }
  }, []);

  async function finish(emulatorSkip = false) {
    if (emulatorSkip && !emulator) return;
    setBusy(true);
    setMessage(
      emulatorSkip
        ? 'Emulator: saving a PIN-only vault…'
        : 'Hold the YubiKey on the phone. Creating the key takes about 10–15 seconds. Keep it there until this screen moves on.',
    );
    try {
      const mnemonic = parseImportPhrase(phrase, checksumWord ?? undefined);
      const pin = enrollmentPin ?? appPin;
      const wallet = await enrollVault({
        appPin: pin,
        pivPin: emulatorSkip ? undefined : pivPin,
        mnemonic,
        network: importNetwork,
        emulatorSkip,
      });
      setPhrase('');
      setChecksumWord(null);
      setEnrollmentPin(null);
      setSelectedNetwork(importNetwork);
      setSession(wallet, { appPin: pin });
      router.replace('/wallet-boot');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Enrollment failed.');
    } finally {
      setBusy(false);
    }
  }

  if (vault) {
    return (
      <Page>
        <BackHeader title="Setup" onBack={() => router.back()} />
        <Panel>
          <Text style={[styles.title, { color: colors.foreground }]}>A vault is already on this phone.</Text>
          <Text style={[styles.copy, { color: colors.mutedForeground }]}>
            Unlock it with your PIN and YubiKey. This app does not generate a new seed.
          </Text>
        </Panel>
      </Page>
    );
  }

  return (
    <Page>
      <BackHeader title="Import vault" onBack={() => (step === 0 ? router.back() : setStep(step - 1))} />
      <View style={styles.heading}>
        <Eyebrow>
          Step {step + 1} of {steps.length} · Mainnet
        </Eyebrow>
        <Text style={[styles.title, { color: colors.foreground }]}>{stepTitle(currentStepId)}</Text>
      </View>

      {currentStepId === 'strongbox' ? (
        <>
          <Panel style={styles.checklist}>
            <SecurityRow
              icon="smartphone"
              title="Android StrongBox"
              detail={
                boxOk
                  ? boxOk
                  : 'Tap verify. This creates a StrongBox AES key, reads its Keystore security level, and round-trips encrypt/decrypt. TEE-only keys are rejected.'
              }
              state={boxOk ? 'Proven' : 'Not proven'}
            />
            <SecurityRow
              icon="hash"
              title="App PIN"
              detail="Wraps the seed encryption key"
              state="Required"
            />
            <SecurityRow
              icon="key"
              title="YubiKey 5 NFC"
              detail="Generates RSA-2048 in PIV retired slot 82"
              state="Required"
            />
          </Panel>
          <Text style={[styles.copy, { color: colors.mutedForeground }]}>
            This wallet never generates a seed. It always uses Bitcoin mainnet (BIP84).
          </Text>
          {boxError ? (
            <Text style={[styles.copy, { color: colors.destructive }]}>{boxError}</Text>
          ) : null}
          {boxOk ? (
            <Text style={[styles.copy, { color: colors.primary }]}>{boxOk}</Text>
          ) : null}
          <ActionButton
            title={probing ? 'Probing StrongBox…' : 'Verify StrongBox'}
            icon="smartphone"
            tone="secondary"
            onPress={() => void verifyStrongBox()}
            disabled={probing}
            testID="setup-verify-strongbox"
          />
          <ActionButton
            title="Continue"
            icon="arrow-right"
            onPress={() => setStep((value) => value + 1)}
            disabled={!boxOk && !emulator}
            testID="setup-strongbox-continue"
          />
          {emulator ? (
            <Text style={[styles.copy, { color: colors.mutedForeground }]}>
              Emulator detected. You can continue without StrongBox, then skip the YubiKey on the last step. A physical phone still requires both.
            </Text>
          ) : null}
        </>
      ) : null}

      {currentStepId === 'pin' ? (
        <>
          <Panel>
            <Text style={[styles.copy, { color: colors.mutedForeground }]}>
              Mainnet only. Point your Mempool backend at Settings → Network after import.
            </Text>
            <Field
              label="App PIN"
              value={appPin}
              onChangeText={(value) => setAppPin(value.replace(/\D/g, ''))}
              keyboardType="number-pad"
              secure
            />
            <Field
              label="Confirm app PIN"
              value={appPinConfirm}
              onChangeText={(value) => setAppPinConfirm(value.replace(/\D/g, ''))}
              keyboardType="number-pad"
              secure
            />
          </Panel>
          <ActionButton
            title="Continue"
            icon="arrow-right"
            onPress={() => setStep((value) => value + 1)}
            disabled={appPin.length < 6 || appPin !== appPinConfirm}
          />
        </>
      ) : null}

      {currentStepId === 'mempool' ? (
        <MempoolBackendPanel
          network={importNetwork}
          mode="setup"
          onSetupContinue={() => setStep((value) => value + 1)}
          onSetupOffline={() => setStep((value) => value + 1)}
        />
      ) : null}

      {currentStepId === 'phrase' ? (
        <>
          <Panel>
            <Field
              label="BIP39 phrase"
              value={phrase}
              onChangeText={(value) => {
                setPhrase(value);
                setChecksumWord(null);
              }}
              placeholder="12 or 24 words"
              multiline
              testID="import-phrase"
            />
            <Text style={[styles.copy, { color: colors.mutedForeground }]}>
              {words.length} word{words.length === 1 ? '' : 's'} entered.
              {importedMnemonic
                ? ` Valid ${normalizeWords(importedMnemonic).length}-word BIP39 phrase.`
                : words.length === 12 || words.length === 24
                  ? ' Checking BIP39 checksum…'
                  : words.length === 11
                    ? ' Pick one of 128 valid 12th words below, or tap Fill checksum (uses leftover entropy bits 0000000).'
                    : words.length === 23
                      ? ' Pick one of 8 valid 24th words below. The first 3 bits of that word finish the entropy; tap Fill checksum to use 000.'
                      : ' Paste a 12-word or 24-word phrase.'}
            </Text>
            {phraseError ? (
              <Text style={[styles.copy, { color: colors.destructive }]}>{phraseError}</Text>
            ) : null}
            {checksumOptions.length > 0 ? (
              <View style={styles.wordWrap}>
                {checksumOptions.map((word) => (
                  <Pressable
                    key={word}
                    onPress={() => {
                      setPhrase(`${words.join(' ')} ${word}`);
                      setChecksumWord(null);
                    }}
                    style={[
                      styles.wordChip,
                      {
                        backgroundColor:
                          checksumWord === word ? colors.primary : colors.secondary,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color:
                          checksumWord === word
                            ? colors.primaryForeground
                            : colors.foreground,
                        fontWeight: '700',
                        fontSize: 12,
                      }}
                    >
                      {word}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {fingerprint ? (
              <View style={styles.fingerprintBox}>
                <Text style={[styles.copy, { color: colors.mutedForeground }]}>
                  BIP32 master fingerprint
                </Text>
                <Text
                  selectable
                  testID="master-fingerprint"
                  style={[styles.fingerprint, { color: colors.foreground }]}
                >
                  {fingerprint}
                </Text>
              </View>
            ) : null}
          </Panel>
          {words.length === 11 || words.length === 23 ? (
            <ActionButton
              title={
                checksumWord
                  ? `Checksum: ${checksumWord}`
                  : words.length === 11
                    ? 'Fill 12th-word checksum'
                    : 'Fill 24th-word checksum'
              }
              icon="check"
              tone="secondary"
              onPress={fillChecksum}
              testID="fill-checksum"
            />
          ) : null}
          <ActionButton
            title="Continue"
            icon="arrow-right"
            onPress={() => {
              if (!importedMnemonic) {
                Alert.alert(
                  'Phrase not accepted',
                  phraseError || 'Enter a valid 12-word or 24-word BIP39 phrase.',
                );
                return;
              }
              setStep((value) => value + 1);
            }}
            disabled={!importedMnemonic}
          />
        </>
      ) : null}

      {currentStepId === 'yubikey' ? (
        <>
          <Panel>
            <Field
              label="YubiKey PIV PIN"
              value={pivPin}
              onChangeText={setPivPin}
              keyboardType="number-pad"
              secure
            />
            <Text style={[styles.copy, { color: colors.mutedForeground }]}>
              4 to 8 digits. Use the PIN already set on this YubiKey, not extra padding digits.
            </Text>
            {fingerprint ? (
              <Text selectable style={[styles.fingerprint, { color: colors.foreground }]}>
                Master fingerprint {fingerprint}
              </Text>
            ) : null}
            <Text style={[styles.copy, { color: colors.mutedForeground }]}>
              This writes an RSA-2048 key on the YubiKey. That step takes about 10–15 seconds. Keep the key against the phone the whole time. It does not generate a Bitcoin seed.
            </Text>
          </Panel>
          {message ? (
            <Text style={[styles.copy, { color: busy ? colors.foreground : colors.destructive }]}>{message}</Text>
          ) : null}
          <ActionButton
            title={busy ? 'Hold YubiKey, about 15 seconds…' : 'Import and wrap seed'}
            icon="lock"
            onPress={() => void finish(false)}
            disabled={busy || pivPin.length < 4 || pivPin.length > 8}
            testID="enroll-submit"
          />
          {emulator ? (
            <ActionButton
              title={busy ? 'Saving…' : 'Skip YubiKey (emulator)'}
              icon="fast-forward"
              tone="secondary"
              onPress={() => void finish(true)}
              disabled={busy}
              testID="enroll-skip-yubi"
            />
          ) : null}
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 9, marginTop: 6 },
  title: { fontSize: 27, fontWeight: '700', letterSpacing: -0.7, lineHeight: 34 },
  copy: { fontSize: 13, lineHeight: 20 },
  checklist: { paddingHorizontal: 16, paddingVertical: 8, gap: 0 },
  wordWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wordChip: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  fingerprintBox: { gap: 6, paddingTop: 8 },
  fingerprint: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 1.6,
    fontVariant: ['tabular-nums'],
  },
  networkRow: { flexDirection: 'row', gap: 10 },
  networkChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
});
