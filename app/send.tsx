import React, { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, BackHeader, Eyebrow, Field, Page, Panel } from '@/components/WalletUI';
import { AmountUnitToggle, type AmountUnit } from '@/components/AmountUnitToggle';
import { SendCoinControl } from '@/components/SendCoinControl';
import { SendFeePanel } from '@/components/SendFeePanel';
import { SendReviewPanel } from '@/components/SendReviewPanel';
import { SendSuccessPanel, type SendSuccessInfo } from '@/components/SendSuccessPanel';
import * as Clipboard from 'expo-clipboard';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import {
  btcToSats,
  broadcastTx,
  buildAndSignPayment,
  estimateMaxSendFromUtxos,
  estimateMaxSendSats,
  isTxConfirmed,
  utxoOutpointKey,
  type WalletScanBounds,
} from '@/services/bitcoin';
import { networkCoinLabel } from '@/services/network';
import { formatChainHttpError } from '@/services/chainErrors';
import { parsePaymentRequest, resolveRecipientInput } from '@/services/paymentUri';
import {
  buildSendReviewSnapshot,
  type PaymentOptimization,
  type SendReviewSnapshot,
} from '@/services/sendValidation';
import {
  allocateChangeIndex,
  getWalletScanBounds,
  peekNextChangeIndex,
} from '@/services/vault';

export default function SendScreen() {
  const colors = useColors();
  const router = useRouter();
  const {
    session,
    verifySpendPin,
    refresh,
    balanceDisplayUnit,
    setBalanceDisplayUnit,
    utxoRows,
    utxosLoaded,
    chainRefreshing,
  } = useWallet();
  const coin = networkCoinLabel(session?.network ?? 'mainnet');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [amountUnit, setAmountUnit] = useState<AmountUnit>(balanceDisplayUnit);
  const [appPin, setAppPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanLocked, setScanLocked] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [selectedUtxoKeys, setSelectedUtxoKeys] = useState<Set<string>>(() => new Set());
  const [feeRateSatPerVbyte, setFeeRateSatPerVbyte] = useState(6);
  const [scanBounds, setScanBounds] = useState<WalletScanBounds>({ externalThrough: 1, internalThrough: 0 });
  const [review, setReview] = useState<SendReviewSnapshot | null>(null);
  const [enableRbf, setEnableRbf] = useState(true);
  const [optimization, setOptimization] = useState<PaymentOptimization>('efficiency');
  const [sendSuccess, setSendSuccess] = useState<SendSuccessInfo | null>(null);
  const [confirmBusyLabel, setConfirmBusyLabel] = useState<string | null>(null);

  const loadScanBounds = useCallback(async () => {
    if (!session) {
      setScanBounds({ externalThrough: 1, internalThrough: 0 });
      return;
    }
    setScanBounds(await getWalletScanBounds(session.network));
  }, [session]);

  useFocusEffect(
    useCallback(() => {
      setAmountUnit(balanceDisplayUnit);
      void loadScanBounds();
      if (session) void refresh();
    }, [balanceDisplayUnit, loadScanBounds, refresh, session]),
  );

  function selectedUtxos() {
    return utxoRows.filter((row) => selectedUtxoKeys.has(utxoOutpointKey(row)));
  }

  function toggleUtxo(key: string) {
    setSelectedUtxoKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function selectAllConfirmed() {
    setSelectedUtxoKeys(
      new Set(utxoRows.filter((row) => isTxConfirmed(row.status)).map((row) => utxoOutpointKey(row))),
    );
  }

  function clearCoinSelection() {
    setSelectedUtxoKeys(new Set());
  }

  function parseAmountToSats(raw: string): number {
    const trimmed = raw.trim();
    if (!trimmed) {
      throw new Error('Enter an amount.');
    }
    if (amountUnit === 'sats') {
      if (!/^\d+$/.test(trimmed)) {
        throw new Error('Sats must be a whole number.');
      }
      const sats = Number(trimmed);
      if (!Number.isSafeInteger(sats) || sats <= 0) {
        throw new Error('Enter a valid satoshi amount.');
      }
      return sats;
    }
    return btcToSats(trimmed);
  }

  function switchAmountUnit(next: AmountUnit) {
    if (next === amountUnit) return;
    const trimmed = amount.trim();
    if (trimmed) {
      try {
        if (amountUnit === 'btc' && next === 'sats') {
          setAmount(String(parseAmountToSats(trimmed)));
        } else if (amountUnit === 'sats' && next === 'btc') {
          const sats = Number(trimmed);
          if (/^\d+$/.test(trimmed) && sats > 0) {
            setAmount((sats / 100_000_000).toFixed(8).replace(/0+$/, '').replace(/\.$/, ''));
          }
        }
      } catch {
        setAmount('');
      }
    }
    setAmountUnit(next);
    void setBalanceDisplayUnit(next);
  }

  function amountSatsOrNull(): number | null {
    const trimmed = amount.trim();
    if (!trimmed) return null;
    try {
      return parseAmountToSats(trimmed);
    } catch {
      return null;
    }
  }

  function fillMaxAmount() {
    if (!session) return;
    void (async () => {
      setMessage(null);
      try {
        const bounds = await getWalletScanBounds(session.network);
        const picked = selectedUtxos();
        let maxSats: number;
        if (picked.length > 0) {
          maxSats = estimateMaxSendFromUtxos(picked, feeRateSatPerVbyte);
        } else {
          maxSats = await estimateMaxSendSats(session, bounds, feeRateSatPerVbyte);
        }
        if (maxSats <= 0) {
          setMessage(picked.length > 0 ? 'Selected coins have nothing to send.' : 'No confirmed balance to send.');
          return;
        }
        if (amountUnit === 'sats') {
          setAmount(String(maxSats));
        } else {
          setAmount((maxSats / 100_000_000).toFixed(8).replace(/0+$/, '').replace(/\.$/, ''));
        }
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Could not estimate max amount.');
      }
    })();
  }

  async function startReview() {
    if (!session || review) return;
    setMessage(null);
    setBusy(true);
    try {
      const amountSats = parseAmountToSats(amount);
      const bounds = await getWalletScanBounds(session.network);
      const peekChange = await peekNextChangeIndex(session.network);
      const payment = resolveRecipientInput(to);
      const snapshot = await buildSendReviewSnapshot(session, {
        payment,
        amountSats,
        feeRateSatPerVbyte,
        scanBounds: bounds,
        selectedUtxos: selectedUtxos(),
        peekChangeIndex: peekChange,
        enableRbf,
        optimization,
      });
      setReview(snapshot);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not prepare this payment.');
    } finally {
      setBusy(false);
    }
  }

  function resetSendForm() {
    setSendSuccess(null);
    setReview(null);
    setTo('');
    setAmount('');
    setAppPin('');
    setMessage(null);
    setConfirmBusyLabel(null);
    clearCoinSelection();
  }

  async function confirmSend() {
    if (!session || !review) return;
    if (appPin.length < 6) {
      setMessage('Enter your app PIN to sign.');
      return;
    }
    const reviewSnapshot = review;
    setBusy(true);
    setMessage(null);
    try {
      setConfirmBusyLabel('Verifying PIN…');
      await verifySpendPin(appPin);
      setConfirmBusyLabel('Signing…');
      const stonewallIndex = reviewSnapshot.stonewall ? await allocateChangeIndex(session.network) : undefined;
      const changeIndex = reviewSnapshot.plan.change > 0 ? await allocateChangeIndex(session.network) : undefined;
      const raw = await buildAndSignPayment({
        wallet: session,
        to: reviewSnapshot.to,
        amountSats: reviewSnapshot.amountSats,
        plan: reviewSnapshot.plan,
        changeIndex,
        stonewallDecoyIndex: stonewallIndex,
        enableRbf: reviewSnapshot.enableRbf,
      });
      setConfirmBusyLabel('Broadcasting…');
      const txid = await broadcastTx(session.network, raw);
      setSendSuccess({
        txid,
        to: reviewSnapshot.to,
        amountSats: reviewSnapshot.amountSats,
        feeSats: reviewSnapshot.feeSats,
        stonewall: Boolean(reviewSnapshot.stonewall),
      });
      setReview(null);
      setAppPin('');
      clearCoinSelection();
      void refresh({ force: true });
    } catch (error) {
      setMessage(formatChainHttpError(error));
    } finally {
      setBusy(false);
      setConfirmBusyLabel(null);
    }
  }

  async function openScanner() {
    const current = permission?.granted ? permission : await requestPermission();
    if (!current.granted) {
      setMessage('Camera permission is required to scan a payment QR.');
      return;
    }
    setScanLocked(false);
    setScanning(true);
  }

  function onScan({ data }: { data: string }) {
    if (scanLocked) return;
    setScanLocked(true);
    try {
      const payment = parsePaymentRequest(data);
      setTo(payment.bip21 ?? payment.address);
      if (payment.amountBtc) {
        if (amountUnit === 'sats') {
          setAmount(String(btcToSats(payment.amountBtc)));
        } else {
          setAmount(payment.amountBtc);
        }
      }
      setMessage(`Scanned ${payment.address}`);
      setScanning(false);
    } catch (error) {
      setScanLocked(false);
      setMessage(error instanceof Error ? error.message : 'Could not read that QR code.');
    }
  }

  if (sendSuccess) {
    return (
      <Page>
        <BackHeader title="Send bitcoin" onBack={() => resetSendForm()} />
        <SendSuccessPanel
          success={sendSuccess}
          coinLabel={coin}
          amountUnit={amountUnit}
          onCopyTxid={() => {
            void Clipboard.setStringAsync(sendSuccess.txid);
            setMessage('Transaction ID copied');
          }}
          onViewActivity={() => {
            resetSendForm();
            router.push('/(tabs)/activity');
          }}
          onDone={() => {
            resetSendForm();
            router.back();
          }}
        />
        {message ? (
          <Panel style={[styles.messagePanel, { borderColor: colors.border, backgroundColor: colors.secondary }]}>
            <Text style={[styles.messageText, { color: colors.foreground }]}>{message}</Text>
          </Panel>
        ) : null}
      </Page>
    );
  }

  if (!session) {
    return (
      <Page>
        <BackHeader title="Send bitcoin" onBack={() => router.back()} />
        <Panel style={styles.panel}>
          <Text style={[styles.title, { color: colors.foreground }]}>Signing is locked</Text>
          <Text style={[styles.copy, { color: colors.mutedForeground }]}>
            Unlock the vault first, then confirm spend with your app PIN.
          </Text>
        </Panel>
      </Page>
    );
  }

  return (
    <Page>
      <BackHeader title="Send bitcoin" onBack={() => router.back()} />
      <Panel>
        <Text style={[styles.title, { color: colors.foreground }]}>Send</Text>
        <Field
          label="Address"
          value={to}
          onChangeText={setTo}
          placeholder=""
        />
        <Eyebrow>Amount</Eyebrow>
        <AmountUnitToggle value={amountUnit} onChange={switchAmountUnit} disabled={busy} />
        <Field
          label=""
          value={amount}
          onChangeText={(text) => {
            if (amountUnit === 'sats') {
              setAmount(text.replace(/\D/g, ''));
              return;
            }
            setAmount(text);
          }}
          placeholder=""
          keyboardType={amountUnit === 'sats' ? 'number-pad' : 'decimal-pad'}
        />
        <ActionButton
          title="Max"
          icon="maximize-2"
          tone="secondary"
          onPress={fillMaxAmount}
          disabled={busy}
        />
        <ActionButton title="Scan payment QR" icon="camera" tone="secondary" onPress={() => void openScanner()} />
        <SendCoinControl
          rows={utxoRows}
          loading={chainRefreshing && !utxosLoaded}
          selectedKeys={selectedUtxoKeys}
          coinLabel={coin}
          amountUnit={amountUnit}
          onToggle={toggleUtxo}
          onSelectAllConfirmed={selectAllConfirmed}
          onClear={clearCoinSelection}
          disabled={busy || review != null}
        />
      </Panel>

      <Panel style={review ? { opacity: 0.55 } : undefined}>
        <SendFeePanel
          network={session.network}
          session={session}
          amountSats={amountSatsOrNull()}
          feeRateSatPerVbyte={feeRateSatPerVbyte}
          onFeeRateChange={setFeeRateSatPerVbyte}
          selectedUtxos={selectedUtxos()}
          scanBounds={scanBounds}
          stonewall={optimization === 'stonewall'}
          disabled={busy || review != null}
        />
        <Pressable
          style={[styles.rbfRow, { borderColor: colors.border }]}
          onPress={() => setEnableRbf((prev) => !prev)}
          disabled={busy || review != null}
        >
          <Text style={[styles.rbfLabel, { color: colors.foreground }]}>Replace-by-fee (BIP125)</Text>
          <Text style={{ color: enableRbf ? colors.foreground : colors.mutedForeground }}>
            {enableRbf ? 'On' : 'Off'}
          </Text>
        </Pressable>
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          With RBF on, inputs use sequence 0xfffffffd so you can bump the fee later from a node or compatible wallet.
        </Text>
        <Eyebrow>Payment</Eyebrow>
        <View style={styles.optimizeRow}>
          {(
            [
              { id: 'efficiency' as const, label: 'Efficiency' },
              { id: 'stonewall' as const, label: 'Stonewall' },
            ] as const
          ).map((option) => {
            const selected = optimization === option.id;
            return (
              <Pressable
                key={option.id}
                disabled={busy || review != null}
                onPress={() => setOptimization(option.id)}
                style={[
                  styles.optimizeChip,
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
                    fontSize: 13,
                  }}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          {optimization === 'stonewall'
            ? 'Stonewall spends at least two of your coins and creates a second output of the same amount that comes back to this wallet. You need balance for twice the payment, plus the fee. That equal amount is not an extra cost.'
            : 'Efficiency sends a normal payment: one output to the recipient, and change back to you when some is left.'}
        </Text>
      </Panel>

      {review ? (
        <SendReviewPanel
          review={review}
          coinLabel={coin}
          amountUnit={amountUnit}
          busy={busy}
          busyLabel={confirmBusyLabel ?? undefined}
          pinReady={appPin.length >= 6}
          onConfirm={() => void confirmSend()}
          onBack={() => {
            setReview(null);
            setMessage(null);
          }}
        />
      ) : null}

      <Panel>
        <Field label="App PIN" value={appPin} onChangeText={setAppPin} keyboardType="number-pad" secure />
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          Sending needs your app PIN even while the wallet is unlocked, so someone with the open app still cannot spend.
        </Text>
      </Panel>

      {message ? (
        <Panel
          style={[
            styles.messagePanel,
            {
              borderColor: colors.border,
              backgroundColor: colors.secondary,
            },
          ]}
        >
          <Text style={[styles.messageText, { color: colors.foreground }]}>{message}</Text>
        </Panel>
      ) : null}
      {review ? null : (
        <ActionButton
          title={busy ? '…' : 'Review send'}
          icon="check-circle"
          onPress={() => void startReview()}
          disabled={busy || !to || !amount}
        />
      )}
      {review ? (
        <Text style={[styles.copy, { color: colors.mutedForeground }]}>
          Confirm on the review card above with your app PIN.
        </Text>
      ) : null}
      <Modal visible={scanning} animationType="slide" onRequestClose={() => setScanning(false)}>
        <View style={styles.scanner}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={scanLocked ? undefined : onScan}
          />
          <View style={styles.scannerOverlay}>
            <Text style={styles.scannerTitle}>Scan a bitcoin QR</Text>
            <Pressable style={styles.closeScan} onPress={() => setScanning(false)}>
              <Text style={styles.closeScanText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: 12,
  },
  rbfRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
  },
  rbfLabel: { fontSize: 14, fontWeight: '600' },
  optimizeRow: { flexDirection: 'row', gap: 8 },
  optimizeChip: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
  },
  title: { fontSize: 18, fontWeight: '700' },
  copy: { fontSize: 13, lineHeight: 20 },
  messagePanel: { borderWidth: 1, paddingVertical: 12, paddingHorizontal: 14 },
  messageText: { fontSize: 13, lineHeight: 20 },
  scanner: { flex: 1, backgroundColor: '#000000' },
  scannerOverlay: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 40,
    gap: 12,
    alignItems: 'center',
  },
  scannerTitle: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  closeScan: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  closeScanText: { color: '#2B2B2B', fontWeight: '700' },
});
