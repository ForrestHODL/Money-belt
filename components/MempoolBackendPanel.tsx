import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Eyebrow, Field, Panel } from '@/components/WalletUI';
import { OnOffToggle } from '@/components/OnOffToggle';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';
import {
  clearCustomBackendUrl,
  defaultBackendHint,
  getCustomBackendUrl,
  hasBackend,
  setCustomBackendUrl,
  testMempoolConnection,
  type BitcoinNetwork,
} from '@/services/network';
import { getTorEnabled, setTorEnabled } from '@/services/torSettings';
import { ensureTorRunning, getTorStatus, stopTor } from 'tor-network';

type Props = {
  network: BitcoinNetwork;
  mode: 'settings' | 'setup';
  onSetupOffline?: () => void;
  onSetupContinue?: () => void;
};

function describeTorLine(enabled: boolean, bootstrap: string): string {
  if (!enabled) {
    return 'Tor is off. Clear-text HTTPS still works; .onion hosts need Tor on.';
  }
  const phase = bootstrap.toLowerCase();
  if (phase === '100' || phase === 'done' || phase === 'connected') {
    return 'Tor is on and ready for .onion Mempool URLs.';
  }
  if (phase === 'off' || phase === 'unavailable') {
    return 'Tor is on. Tap Refresh to connect (first time can take 1–3 minutes).';
  }
  if (/^\d+$/.test(phase)) {
    return `Tor is connecting… ${phase}%`;
  }
  return `Tor status: ${bootstrap}`;
}

export function MempoolBackendPanel({ network, mode, onSetupOffline, onSetupContinue }: Props) {
  const colors = useColors();
  const { refresh, chainTipHeight } = useWallet();
  const [nodeUrl, setNodeUrl] = useState('');
  const [savedUrl, setSavedUrl] = useState('');
  const [nodeMessage, setNodeMessage] = useState<string | null>(null);
  const [nodeBusy, setNodeBusy] = useState(false);
  const [torEnabled, setTorEnabledState] = useState(true);
  const [torBootstrap, setTorBootstrap] = useState('off');
  const [torBusy, setTorBusy] = useState(false);
  const [torMessage, setTorMessage] = useState<string | null>(null);
  const [backendConfigured, setBackendConfigured] = useState(false);

  useEffect(() => {
    void getCustomBackendUrl(network).then((url) => {
      const value = url ?? '';
      setNodeUrl(value);
      setSavedUrl(value);
    });
    void hasBackend(network).then(setBackendConfigured);
  }, [network]);

  function syncTorStatus() {
    if (Platform.OS !== 'android') return;
    try {
      setTorBootstrap(getTorStatus().bootstrap);
    } catch {
      setTorBootstrap('unavailable');
    }
  }

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void getTorEnabled().then(setTorEnabledState);
    syncTorStatus();
  }, []);

  async function confirmNodeUrl() {
    setNodeBusy(true);
    setNodeMessage(null);
    try {
      await setCustomBackendUrl(network, nodeUrl);
      setSavedUrl(nodeUrl.trim());
      setBackendConfigured(true);
      setNodeMessage(
        network === 'mainnet'
          ? 'Backend confirmed. Balance and sends use this Mempool API.'
          : 'Backend confirmed. Testnet uses this URL instead of the public API.',
      );
    } catch (error) {
      setNodeMessage(error instanceof Error ? error.message : 'Could not confirm the URL.');
    } finally {
      setNodeBusy(false);
    }
  }

  async function testNode() {
    setNodeBusy(true);
    setNodeMessage(null);
    try {
      await setCustomBackendUrl(network, nodeUrl);
      setSavedUrl(nodeUrl.trim());
      setBackendConfigured(true);
      const height = await testMempoolConnection(network);
      setNodeMessage(`Connected. Tip height ${height}.`);
      await refresh();
    } catch (error) {
      setNodeMessage(error instanceof Error ? error.message : 'Connection test failed.');
    } finally {
      setNodeBusy(false);
    }
  }

  async function removeNodeUrl() {
    setNodeBusy(true);
    setNodeMessage(null);
    try {
      await clearCustomBackendUrl(network);
      setNodeUrl('');
      setSavedUrl('');
      setBackendConfigured(false);
      setNodeMessage('Backend cleared. Paste a Mempool URL to sync and send on mainnet.');
    } catch (error) {
      setNodeMessage(error instanceof Error ? error.message : 'Could not clear the URL.');
    } finally {
      setNodeBusy(false);
    }
  }

  async function setTorOnOff(next: boolean) {
    setTorBusy(true);
    setTorMessage(null);
    try {
      await setTorEnabled(next);
      setTorEnabledState(next);
      if (!next) {
        const status = await stopTor();
        setTorBootstrap(status.bootstrap);
        setTorMessage('Tor turned off.');
      } else {
        syncTorStatus();
        setTorMessage('Tor turned on. Tap Refresh to connect.');
      }
    } catch (error) {
      setTorMessage(error instanceof Error ? error.message : 'Could not update Tor.');
    } finally {
      setTorBusy(false);
    }
  }

  async function refreshTor() {
    setTorBusy(true);
    setTorMessage(null);
    try {
      if (!torEnabled) {
        setTorMessage('Turn Tor on first.');
        return;
      }
      const status = await ensureTorRunning();
      setTorBootstrap(status.bootstrap);
      setTorMessage(describeTorLine(true, status.bootstrap));
    } catch (error) {
      setTorMessage(error instanceof Error ? error.message : 'Tor refresh failed.');
    } finally {
      setTorBusy(false);
    }
  }

  async function setupConfirmAndContinue() {
    if (!nodeUrl.trim()) {
      setNodeMessage('Paste your Mempool URL, or continue without a custom backend.');
      return;
    }
    setNodeBusy(true);
    setNodeMessage(null);
    try {
      await setCustomBackendUrl(network, nodeUrl);
      onSetupContinue?.();
    } catch (error) {
      setNodeMessage(error instanceof Error ? error.message : 'Could not confirm the URL.');
    } finally {
      setNodeBusy(false);
    }
  }

  async function setupOffline() {
    setNodeBusy(true);
    setNodeMessage(null);
    try {
      await clearCustomBackendUrl(network);
      setNodeUrl('');
      setSavedUrl('');
      setBackendConfigured(false);
      onSetupOffline?.();
    } catch (error) {
      setNodeMessage(error instanceof Error ? error.message : 'Could not continue offline.');
    } finally {
      setNodeBusy(false);
    }
  }

  const urlDirty = nodeUrl.trim() !== savedUrl.trim();

  return (
    <>
      {Platform.OS === 'android' ? (
        <Panel style={styles.panel}>
          <Eyebrow>Tor</Eyebrow>
          <Text style={[styles.panelTitle, { color: colors.foreground }]}>Hidden services</Text>
          <Text style={[styles.panelCopy, { color: colors.mutedForeground }]}>
            Turn Tor on when your Mempool URL is a .onion address (self-hosted hidden service). Regular
            https:// URLs do not need Tor.
          </Text>
          <OnOffToggle value={torEnabled} onChange={(next) => void setTorOnOff(next)} disabled={torBusy} />
          <ActionButton
            title={torBusy ? 'Working…' : 'Refresh'}
            icon="refresh-cw"
            tone="secondary"
            onPress={() => void refreshTor()}
            disabled={torBusy || !torEnabled}
          />
          <Text style={[styles.statusLine, { color: colors.mutedForeground }]}>
            {describeTorLine(torEnabled, torBootstrap)}
          </Text>
          {torMessage ? (
            <Text style={[styles.message, { color: colors.foreground }]}>{torMessage}</Text>
          ) : null}
        </Panel>
      ) : null}

      <Panel style={styles.panel}>
        <Eyebrow>Mempool</Eyebrow>
        <Text style={[styles.panelTitle, { color: colors.foreground }]}>Mainnet backend</Text>
        <Text style={[styles.panelCopy, { color: colors.mutedForeground }]}>
          {mode === 'setup'
            ? 'Paste your self-hosted Mempool URL (.onion or https), confirm, or continue offline for now.'
            : backendConfigured
              ? 'Balance, activity, fees, and broadcast use this URL.'
              : 'No backend saved. Paste your Mempool API URL to sync and send.'}
        </Text>
        <Field
          label="Mempool URL"
          value={nodeUrl}
          onChangeText={setNodeUrl}
          placeholder="https://mempool.example.com or http://xxxxx.onion"
          autoCapitalize="none"
        />
        {mode === 'settings' ? (
          <>
            <ActionButton
              title={nodeBusy ? 'Confirming…' : 'Confirm'}
              icon="check"
              tone={urlDirty || !savedUrl ? 'primary' : 'secondary'}
              onPress={() => void confirmNodeUrl()}
              disabled={nodeBusy || !nodeUrl.trim()}
            />
            <ActionButton
              title={nodeBusy ? 'Testing…' : 'Test connection'}
              icon="link"
              tone="secondary"
              onPress={() => void testNode()}
              disabled={nodeBusy || !nodeUrl.trim()}
            />
            <ActionButton
              title="Use offline mode"
              icon="wifi-off"
              tone="quiet"
              onPress={() => void removeNodeUrl()}
              disabled={nodeBusy}
            />
          </>
        ) : (
          <>
            <ActionButton
              title={nodeBusy ? 'Confirming…' : 'Confirm and continue'}
              icon="check"
              onPress={() => void setupConfirmAndContinue()}
              disabled={nodeBusy || !nodeUrl.trim()}
            />
            <ActionButton
              title={nodeBusy ? 'Testing…' : 'Test connection'}
              icon="link"
              tone="secondary"
              onPress={() => void testNode()}
              disabled={nodeBusy || !nodeUrl.trim()}
            />
            <ActionButton
              title={nodeBusy ? '…' : 'Continue offline'}
              icon="fast-forward"
              tone="quiet"
              onPress={() => void setupOffline()}
              disabled={nodeBusy}
            />
          </>
        )}
        {nodeMessage ? (
          <Text style={[styles.message, { color: colors.foreground }]}>{nodeMessage}</Text>
        ) : null}
        {mode === 'settings' && chainTipHeight != null ? (
          <Text style={[styles.statusLine, { color: colors.mutedForeground }]}>
            Live chain tip {chainTipHeight.toLocaleString('en-US')} · syncs with wallet refresh
          </Text>
        ) : null}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 10 },
  panelTitle: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
  panelCopy: { fontSize: 12, lineHeight: 18, marginTop: 2 },
  statusLine: { fontSize: 12, lineHeight: 18 },
  message: { fontSize: 11, lineHeight: 17 },
});
