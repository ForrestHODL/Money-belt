import { Platform } from 'react-native';
import { ensureTorRunning, getTorStatus } from 'tor-network';
import { getCustomBackendUrl } from '@/services/network';
import { getTorEnabled, isOnionHost } from '@/services/torSettings';

export function describeTorBootstrap(bootstrap: string): string {
  const phase = bootstrap.toLowerCase();
  if (phase === 'ready' || phase === '100' || phase === 'done' || phase === 'connected') {
    return 'Tor is ready.';
  }
  if (phase === 'starting' || phase === 'idle') {
    return 'Starting Tor…';
  }
  if (phase === 'off' || phase === 'unavailable') {
    return 'Connecting to the Tor network…';
  }
  if (phase.startsWith('bootstrapping:')) {
    const pct = phase.split(':')[1];
    return `Tor is connecting… ${pct}%`;
  }
  if (/^\d+$/.test(phase)) {
    return `Tor is connecting… ${phase}%`;
  }
  return `Tor: ${bootstrap}`;
}

/**
 * After unlock: bootstrap Tor when enabled (Android). Calls onStatus with user-facing lines.
 */
export async function prepareTorAfterUnlock(onStatus: (message: string) => void): Promise<void> {
  if (Platform.OS !== 'android') {
    onStatus('Opening wallet…');
    return;
  }

  const enabled = await getTorEnabled();
  const backend = await getCustomBackendUrl('mainnet');
  const needsTor = Boolean(enabled && backend && isOnionHost(backend));
  if (!needsTor) {
    onStatus(backend ? 'Opening wallet…' : 'Opening wallet offline…');
    return;
  }

  onStatus('Starting Tor for hidden services…');
  const tick = setInterval(() => {
    try {
      onStatus(describeTorBootstrap(getTorStatus().bootstrap));
    } catch {
      onStatus('Starting Tor…');
    }
  }, 450);

  try {
    await ensureTorRunning();
    onStatus('Tor is ready. Opening wallet…');
  } finally {
    clearInterval(tick);
  }
}
