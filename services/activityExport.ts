import * as FileSystem from 'expo-file-system/legacy';
import { Platform, Share } from 'react-native';
import {
  isPendingTx,
  netWalletTxSats,
  type ChainTx,
} from '@/services/bitcoin';
import type { BitcoinNetwork } from '@/services/network';

function csvCell(value: string | number): string {
  const text = String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function formatBlockTimeUtc(seconds?: number): string {
  if (seconds == null) return '';
  return new Date(seconds * 1000).toISOString();
}

export function buildActivityCsv(options: {
  network: BitcoinNetwork;
  txs: ChainTx[];
  walletAddresses: Set<string>;
}): string {
  const header = ['network', 'txid', 'status', 'net_sats', 'block_height', 'block_time_utc'].join(',');
  const lines = options.txs.map((tx) => {
    const pending = isPendingTx(tx);
    const net = netWalletTxSats(tx, options.walletAddresses);
    return [
      csvCell(options.network),
      csvCell(tx.txid),
      csvCell(pending ? 'pending' : 'confirmed'),
      csvCell(net),
      csvCell(pending ? '' : (tx.status.block_height ?? '')),
      csvCell(pending ? '' : formatBlockTimeUtc(tx.status.block_time)),
    ].join(',');
  });
  return [header, ...lines].join('\n');
}

export async function shareActivityCsv(csv: string, network: BitcoinNetwork): Promise<void> {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileUri = `${FileSystem.cacheDirectory}wallet-activity-${network}-${stamp}.csv`;
  await FileSystem.writeAsStringAsync(fileUri, csv, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  const shareUrl =
    Platform.OS === 'android' ? await FileSystem.getContentUriAsync(fileUri) : fileUri;
  await Share.share({
    title: 'wallet-activity.csv',
    url: shareUrl,
    message: Platform.OS === 'android' ? 'Wallet activity export' : undefined,
  });
}