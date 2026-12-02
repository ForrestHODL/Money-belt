const TOR_NATIVE_REJECT = /TorNetwork\.(fetch|ensureRunning)/i;

export function formatMempoolApiHttpError(body: string, status: number): string {
  const trimmed = body.trim();
  if (!trimmed) {
    return `Mempool API error ${status}.`;
  }
  if (/<!DOCTYPE\s+html|<html[\s>]/i.test(trimmed)) {
    const pre = trimmed.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
    const line = pre?.[1]?.trim();
    if (line) {
      return `Mempool API error (${status}): ${line}`;
    }
    return `Mempool API returned an HTML error page (HTTP ${status}). Check Settings → Network URL.`;
  }
  if (trimmed.length > 240) {
    return `${trimmed.slice(0, 240)}…`;
  }
  return trimmed;
}

export function formatChainHttpError(error: unknown, url?: string): string {
  const raw = error instanceof Error ? error.message : String(error);
  const onion = url ? isOnionUrl(url) : /\.onion/i.test(raw);

  if (TOR_NATIVE_REJECT.test(raw) || (onion && /IOException|failed|rejected/i.test(raw))) {
    if (/ensureRunning|bootstrap|bootstrapping/i.test(raw)) {
      return (
        'Tor is still starting. Open Settings → Network, expand Network, turn Tor on and tap Refresh. ' +
        'Or turn Tor off and use a clear-text HTTPS Mempool URL.'
      );
    }
  return (
      'Could not reach your Mempool backend over Tor. Check the .onion URL in Settings → Network, ' +
      'wait for Tor to finish connecting, or switch to a regular https:// API.'
    );
  }

  if (/Network request failed|Unable to resolve host|ECONNREFUSED|ETIMEDOUT/i.test(raw)) {
    return (
      'No connection to the Mempool API. On an emulator, enable internet; in Settings → Network confirm the backend URL ' +
      'or add your mainnet Mempool URL in Settings → Network.'
    );
  }

  return raw || 'Could not refresh chain data.';
}

function isOnionUrl(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith('.onion');
  } catch {
    return false;
  }
}
