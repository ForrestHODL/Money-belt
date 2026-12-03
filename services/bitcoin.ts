import { HDKey, HARDENED_OFFSET } from '@scure/bip32';
import { mnemonicToSeedSync } from '@scure/bip39';
import * as btc from '@scure/btc-signer';
import { hex } from '@scure/base';
import {
  derivationPathFor,
  mempoolRecommendedFeesUrl,
  resolveMempoolApiBaseUrl,
  type BitcoinNetwork,
} from '@/services/network';
import { formatMempoolApiHttpError } from '@/services/chainErrors';
import { chainHttpFetch } from '@/services/httpClient';
import { getReceiveLabelMap } from '@/services/receiveLabels';
import { randomBytes } from '@noble/hashes/utils';

type BtcNetwork = typeof btc.NETWORK | typeof btc.TEST_NETWORK;

function chainParams(network: BitcoinNetwork): BtcNetwork {
  return network === 'testnet' ? btc.TEST_NETWORK : btc.NETWORK;
}

export type DerivedWallet = {
  network: BitcoinNetwork;
  mnemonic: string;
  seed: Uint8Array;
  masterFingerprint: string;
};

export type ReceiveKey = {
  receiveIndex: number;
  address: string;
  script: Uint8Array;
  privateKey: Uint8Array;
  publicKey: Uint8Array;
};

export type Utxo = {
  txid: string;
  vout: number;
  value: number;
  status: {
    confirmed: boolean;
    block_height?: number;
    block_time?: number;
  };
};

export type KeyChain = 0 | 1;

export type AddressKeyRef = {
  keyChain: KeyChain;
  keyIndex: number;
};

export type TaggedUtxo = Utxo & AddressKeyRef;

export type WalletUtxoRow = TaggedUtxo & {
  address: string;
  derivationPath: string;
  /** User label from Receive (external /0/i only). */
  label?: string;
};

export const DUST_SATS = 546;
export const MIN_RELAY_FEE_RATE_SAT_VB = 1;

export type AddressSummary = {
  chain_stats: {
    funded_txo_sum: number;
    spent_txo_sum: number;
    tx_count: number;
  };
  mempool_stats: {
    funded_txo_sum: number;
    spent_txo_sum: number;
    tx_count: number;
  };
};

export type ChainTx = {
  txid: string;
  status: { confirmed: boolean; block_time?: number; block_height?: number };
  vout: { scriptpubkey_address?: string; value: number }[];
  vin: { prevout?: { scriptpubkey_address?: string; value: number } }[];
};

export function addressPathLabel(network: BitcoinNetwork, ref: AddressKeyRef): string {
  return `${derivationPathFor(network)}/${ref.keyChain}/${ref.keyIndex}'`;
}

export function receivePathLabel(network: BitcoinNetwork, receiveIndex: number): string {
  return addressPathLabel(network, { keyChain: 0, keyIndex: receiveIndex });
}

export function changePathLabel(network: BitcoinNetwork, changeIndex: number): string {
  return addressPathLabel(network, { keyChain: 1, keyIndex: changeIndex });
}

export function masterFingerprintHex(mnemonic: string): string {
  const seed = mnemonicToSeedSync(mnemonic);
  const master = HDKey.fromMasterSeed(seed);
  const fingerprint = (master.fingerprint >>> 0).toString(16).padStart(8, '0').toUpperCase();
  seed.fill(0);
  return fingerprint;
}

export function deriveWallet(mnemonic: string, network: BitcoinNetwork): DerivedWallet {
  const seed = mnemonicToSeedSync(mnemonic);
  const master = HDKey.fromMasterSeed(seed);
  return {
    network,
    mnemonic: '',
    seed,
    masterFingerprint: (master.fingerprint >>> 0).toString(16).padStart(8, '0').toUpperCase(),
  };
}

function deriveKeyAtChain(wallet: DerivedWallet, keyChain: KeyChain, keyIndex: number): ReceiveKey {
  const master = HDKey.fromMasterSeed(wallet.seed);
  const account = master.derive(derivationPathFor(wallet.network));
  const child = account.deriveChild(keyChain).deriveChild(keyIndex + HARDENED_OFFSET);
  const params = chainParams(wallet.network);
  if (!child.privateKey || !child.publicKey) {
    throw new Error(`Could not derive key at ${keyChain}/${keyIndex}'.`);
  }
  const payment = btc.p2wpkh(child.publicKey, params);
  if (!payment.address || !payment.script) {
    throw new Error(`Could not build address at ${keyChain}/${keyIndex}.`);
  }
  return {
    receiveIndex: keyIndex,
    address: payment.address,
    script: payment.script,
    privateKey: child.privateKey,
    publicKey: child.publicKey,
  };
}

export function deriveReceiveKey(wallet: DerivedWallet, receiveIndex: number): ReceiveKey {
  return deriveKeyAtChain(wallet, 0, receiveIndex);
}

export function deriveChangeKey(wallet: DerivedWallet, changeIndex: number): ReceiveKey {
  return deriveKeyAtChain(wallet, 1, changeIndex);
}

export function deriveAddressKey(wallet: DerivedWallet, ref: AddressKeyRef): ReceiveKey {
  return deriveKeyAtChain(wallet, ref.keyChain, ref.keyIndex);
}

export function walletReceiveAddresses(wallet: DerivedWallet, usedAddressCount: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < usedAddressCount; i += 1) {
    out.push(deriveReceiveKey(wallet, i).address);
  }
  return out;
}

export function addressHasActivity(summary: AddressSummary): boolean {
  return summary.chain_stats.tx_count > 0 || summary.mempool_stats.tx_count > 0;
}

export function wipeDerived(wallet: DerivedWallet | null) {
  if (!wallet) return;
  wallet.seed.fill(0);
  const phraseLength = wallet.mnemonic.length;
  wallet.mnemonic = ' '.repeat(phraseLength);
  wallet.mnemonic = '';
}

/** GET/POST against Mempool REST paths under `/api` (address, tx, blocks, …). */
async function mempoolApi<T>(network: BitcoinNetwork, path: string, init?: RequestInit): Promise<T> {
  const base = await resolveMempoolApiBaseUrl(network);
  const response = await chainHttpFetch(`${base}${path}`, init);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(formatMempoolApiHttpError(body, response.status));
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }
  return (await response.text()) as T;
}

export async function fetchAddressSummary(
  network: BitcoinNetwork,
  address: string,
): Promise<AddressSummary> {
  return mempoolApi<AddressSummary>(network, `/address/${address}`);
}

export async function fetchUtxos(network: BitcoinNetwork, address: string): Promise<Utxo[]> {
  return mempoolApi<Utxo[]>(network, `/address/${address}/utxo`);
}

/** Outputs from mempool txs paying this address (some backends omit these from `/utxo`). */
export async function fetchMempoolUtxosForAddress(
  network: BitcoinNetwork,
  address: string,
): Promise<Utxo[]> {
  const txs = await fetchMempoolTxs(network, address).catch(() => [] as ChainTx[]);
  const utxos: Utxo[] = [];
  for (const tx of txs) {
    if (isTxConfirmed(tx.status)) continue;
    tx.vout.forEach((out, vout) => {
      if (out.scriptpubkey_address === address && out.value > 0) {
        utxos.push({
          txid: tx.txid,
          vout,
          value: out.value,
          status: { confirmed: false },
        });
      }
    });
  }
  return utxos;
}

export async function fetchUtxosIncludingMempool(
  network: BitcoinNetwork,
  address: string,
): Promise<Utxo[]> {
  const [chainUtxos, mempoolUtxos] = await Promise.all([
    fetchUtxos(network, address),
    fetchMempoolUtxosForAddress(network, address),
  ]);
  const merged = new Map<string, Utxo>();
  for (const utxo of chainUtxos) {
    merged.set(utxoOutpointKey(utxo), utxo);
  }
  for (const utxo of mempoolUtxos) {
    const key = utxoOutpointKey(utxo);
    if (!merged.has(key)) {
      merged.set(key, utxo);
    }
  }
  return [...merged.values()];
}

export async function fetchTxs(network: BitcoinNetwork, address: string): Promise<ChainTx[]> {
  return mempoolApi<ChainTx[]>(network, `/address/${address}/txs`);
}

export async function fetchMempoolTxs(network: BitcoinNetwork, address: string): Promise<ChainTx[]> {
  return mempoolApi<ChainTx[]>(network, `/address/${address}/txs/mempool`);
}

export function isTxConfirmed(status: {
  confirmed?: boolean;
  block_height?: number;
  block_time?: number;
}): boolean {
  if (status.confirmed === true) return true;
  if (typeof status.block_height === 'number' && status.block_height > 0) return true;
  return false;
}

export function isPendingTx(tx: ChainTx): boolean {
  return !isTxConfirmed(tx.status);
}

function compareTxHistory(a: ChainTx, b: ChainTx): number {
  const aConfirmed = isTxConfirmed(a.status);
  const bConfirmed = isTxConfirmed(b.status);
  if (aConfirmed !== bConfirmed) {
    return aConfirmed ? 1 : -1;
  }
  return (b.status.block_time ?? 0) - (a.status.block_time ?? 0);
}

function mergeChainTx(into: Map<string, ChainTx>, tx: ChainTx) {
  const existing = into.get(tx.txid);
  if (!existing) {
    into.set(tx.txid, tx);
    return;
  }
  const existingConfirmed = isTxConfirmed(existing.status);
  const incomingConfirmed = isTxConfirmed(tx.status);
  if (incomingConfirmed && !existingConfirmed) {
    into.set(tx.txid, tx);
    return;
  }
  if (existingConfirmed && !incomingConfirmed) {
    return;
  }
  const existingTime = existing.status.block_time ?? 0;
  const incomingTime = tx.status.block_time ?? 0;
  if (incomingTime >= existingTime) {
    into.set(tx.txid, tx);
  }
}

export async function fetchFeeRate(network: BitcoinNetwork): Promise<number> {
  const env = await fetchFeeEnvironment(network);
  const normal = env.buckets.find((b) => b.id === 'normal');
  return normal?.satPerVByte ?? env.buckets[0]?.satPerVByte ?? 2;
}

export type FeeEstimateBucket = {
  id: 'fast' | 'normal' | 'minimum';
  label: string;
  targetBlocks: number;
  satPerVByte: number;
};

export type FeeEnvironment = {
  buckets: FeeEstimateBucket[];
  fastestSatPerVByte: number;
  summary: string;
};

function pickEstimate(estimates: Record<string, number>, targetBlocks: number): number {
  const direct = estimates[String(targetBlocks)];
  if (direct != null && Number.isFinite(direct)) {
    return Math.max(1, Math.ceil(direct));
  }
  const numericKeys = Object.keys(estimates)
    .map((key) => Number(key))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  for (const blocks of numericKeys) {
    if (blocks >= targetBlocks) {
      return Math.max(1, Math.ceil(estimates[String(blocks)]));
    }
  }
  const last = numericKeys[numericKeys.length - 1];
  if (last != null) {
    return Math.max(1, Math.ceil(estimates[String(last)]));
  }
  return 2;
}

export function describeFeeEnvironment(fastSatPerVByte: number): string {
  if (fastSatPerVByte <= 3) return 'Very low fee environment';
  if (fastSatPerVByte <= 8) return 'Low fee environment';
  if (fastSatPerVByte <= 25) return 'Moderate fee environment';
  if (fastSatPerVByte <= 75) return 'Elevated fee environment';
  return 'High fee environment';
}

type MempoolRecommendedFees = {
  fastestFee?: number;
  halfHourFee?: number;
  hourFee?: number;
  economyFee?: number;
  minimumFee?: number;
};

function recommendedFeesToEstimates(rec: MempoolRecommendedFees): Record<string, number> {
  const fastest = rec.fastestFee ?? 2;
  const normal = rec.halfHourFee ?? rec.hourFee ?? fastest;
  const minimum = rec.minimumFee ?? rec.economyFee ?? normal;
  return {
    '2': fastest,
    '6': normal,
    '504': minimum,
  };
}

async function fetchFeeEstimatesRecord(network: BitcoinNetwork): Promise<Record<string, number>> {
  const base = await resolveMempoolApiBaseUrl(network);
  const url = mempoolRecommendedFeesUrl(base);
  const response = await chainHttpFetch(url);
  const body = await response.text();
  if (!response.ok) {
    throw new Error(formatMempoolApiHttpError(body, response.status));
  }
  const data = JSON.parse(body) as MempoolRecommendedFees;
  if (
    typeof data !== 'object' ||
    data == null ||
    (!('fastestFee' in data) && !('halfHourFee' in data) && !('minimumFee' in data))
  ) {
    throw new Error('Mempool fee API did not return recommended fees.');
  }
  return recommendedFeesToEstimates(data);
}

export async function fetchFeeEnvironment(network: BitcoinNetwork): Promise<FeeEnvironment> {
  let estimates: Record<string, number>;
  let offlineDefaults = false;
  try {
    estimates = await fetchFeeEstimatesRecord(network);
  } catch {
    estimates = { '2': 2, '6': 2, '504': 1 };
    offlineDefaults = true;
  }
  const defs: { id: FeeEstimateBucket['id']; label: string; targetBlocks: number }[] = [
    { id: 'fast', label: 'Fast', targetBlocks: 2 },
    { id: 'normal', label: 'Normal', targetBlocks: 6 },
    { id: 'minimum', label: 'Minimum', targetBlocks: 504 },
  ];
  const buckets: FeeEstimateBucket[] = defs.map((def) => ({
    ...def,
    satPerVByte: pickEstimate(estimates, def.targetBlocks),
  }));
  const fastest = Math.min(...buckets.map((b) => b.satPerVByte));
  return {
    buckets,
    fastestSatPerVByte: fastest,
    summary: offlineDefaults
      ? 'Fee API unavailable  -  using default rates. Pick a custom sat/vB or fix the network URL.'
      : describeFeeEnvironment(fastest),
  };
}

export function confirmedBalance(summary: AddressSummary): number {
  const chain = summary.chain_stats.funded_txo_sum - summary.chain_stats.spent_txo_sum;
  const mempool = summary.mempool_stats.funded_txo_sum - summary.mempool_stats.spent_txo_sum;
  return chain + mempool;
}

export function balanceFromSummary(summary: AddressSummary): { confirmed: number; pending: number } {
  const confirmed = summary.chain_stats.funded_txo_sum - summary.chain_stats.spent_txo_sum;
  let pending = summary.mempool_stats.funded_txo_sum - summary.mempool_stats.spent_txo_sum;
  if (summary.mempool_stats.tx_count === 0) {
    pending = 0;
  }
  return { confirmed, pending };
}

async function sumBalanceForAddresses(wallet: DerivedWallet, addresses: string[]) {
  let confirmed = 0;
  let pending = 0;
  for (const address of addresses) {
    const summary = await fetchAddressSummary(wallet.network, address);
    const parts = balanceFromSummary(summary);
    confirmed += parts.confirmed;
    pending += parts.pending;
  }
  return { confirmed, pending, total: confirmed + pending };
}

export async function walletTrackedAddresses(
  wallet: DerivedWallet,
  bounds: WalletScanBounds,
): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < bounds.externalThrough; i += 1) {
    out.push(deriveReceiveKey(wallet, i).address);
  }
  for (let i = 0; i < bounds.internalThrough; i += 1) {
    out.push(deriveChangeKey(wallet, i).address);
  }
  return out;
}

export async function fetchWalletBalanceBreakdown(
  wallet: DerivedWallet,
  bounds: WalletScanBounds | number,
): Promise<{ confirmed: number; pending: number; total: number }> {
  const scan: WalletScanBounds =
    typeof bounds === 'number' ? { externalThrough: bounds, internalThrough: 0 } : bounds;
  if (scan.externalThrough <= 0 && scan.internalThrough <= 0) {
    return { confirmed: 0, pending: 0, total: 0 };
  }
  const addresses = await walletTrackedAddresses(wallet, scan);
  return sumBalanceForAddresses(wallet, addresses);
}

export async function fetchWalletBalance(
  wallet: DerivedWallet,
  bounds: WalletScanBounds | number,
): Promise<number> {
  const breakdown = await fetchWalletBalanceBreakdown(wallet, bounds);
  return breakdown.total;
}

export async function fetchWalletTxs(
  wallet: DerivedWallet,
  bounds: WalletScanBounds | number,
): Promise<ChainTx[]> {
  const scan: WalletScanBounds =
    typeof bounds === 'number' ? { externalThrough: bounds, internalThrough: 0 } : bounds;
  if (scan.externalThrough <= 0 && scan.internalThrough <= 0) return [];
  const addresses = await walletTrackedAddresses(wallet, scan);
  const merged = new Map<string, ChainTx>();
  for (const address of addresses) {
    const [history, mempool] = await Promise.all([
      fetchTxs(wallet.network, address),
      fetchMempoolTxs(wallet.network, address).catch(() => [] as ChainTx[]),
    ]);
    for (const tx of history) {
      mergeChainTx(merged, tx);
    }
    for (const tx of mempool) {
      if (isTxConfirmed(tx.status)) continue;
      mergeChainTx(merged, tx);
    }
  }
  return [...merged.values()]
    .map((tx) => ({
      ...tx,
      status: { ...tx.status, confirmed: isTxConfirmed(tx.status) },
    }))
    .sort(compareTxHistory);
}

export type WalletScanBounds = {
  externalThrough: number;
  internalThrough: number;
};

const UTXO_ADDRESS_SCAN_CONCURRENCY = 6;

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workerCount = Math.min(limit, items.length);
  async function worker() {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

export async function gatherWalletUtxos(
  wallet: DerivedWallet,
  bounds: WalletScanBounds | number,
): Promise<TaggedUtxo[]> {
  const scan: WalletScanBounds =
    typeof bounds === 'number'
      ? { externalThrough: bounds, internalThrough: 0 }
      : bounds;
  const all: TaggedUtxo[] = [];

  async function scanChain(
    count: number,
    keyChain: 0 | 1,
    addressAt: (index: number) => { address: string },
  ): Promise<void> {
    if (count <= 0) return;
    const indices = Array.from({ length: count }, (_, i) => i);
    const batches = await mapWithConcurrency(indices, UTXO_ADDRESS_SCAN_CONCURRENCY, async (i) => {
      const { address } = addressAt(i);
      const utxos = await fetchUtxosIncludingMempool(wallet.network, address);
      return utxos.map((utxo) => ({
        ...utxo,
        keyChain,
        keyIndex: i,
        status: { ...utxo.status, confirmed: isTxConfirmed(utxo.status) },
      }));
    });
    for (const batch of batches) all.push(...batch);
  }

  await scanChain(scan.externalThrough, 0, (i) => deriveReceiveKey(wallet, i));
  await scanChain(scan.internalThrough, 1, (i) => deriveChangeKey(wallet, i));
  return all.sort((a, b) => b.value - a.value);
}

export async function listWalletUtxoRows(
  wallet: DerivedWallet,
  bounds: WalletScanBounds | number,
): Promise<WalletUtxoRow[]> {
  const [tagged, labelMap] = await Promise.all([
    gatherWalletUtxos(wallet, bounds),
    getReceiveLabelMap(wallet.network),
  ]);
  return tagged.map((utxo) => {
    const { address } = deriveAddressKey(wallet, utxo);
    const rawLabel = utxo.keyChain === 0 ? labelMap[String(utxo.keyIndex)]?.trim() : '';
    return {
      ...utxo,
      address,
      derivationPath: addressPathLabel(wallet.network, utxo),
      label: rawLabel || undefined,
    };
  });
}

function estimateVBytes(inputCount: number, outputCount: number): number {
  return 10.5 + inputCount * 68 + outputCount * 31;
}

export type StonewallDetails = {
  /** Same size as the payment. This output returns to the wallet. */
  decoySats: number;
  /** Leftover after the payment, the equal output, and the fee. */
  extraChangeSats: number;
};

export type PaymentPlan = {
  selected: TaggedUtxo[];
  fee: number;
  /** Normal payments: the change output. Stonewall: leftover after the equal output. */
  change: number;
  stonewall?: StonewallDetails;
};

export function utxoOutpointKey(utxo: { txid: string; vout: number }): string {
  return `${utxo.txid}:${utxo.vout}`;
}

function buildPaymentPlanFromInputs(
  selected: TaggedUtxo[],
  amountSats: number,
  feeRate: number,
): PaymentPlan {
  if (selected.length === 0) {
    throw new Error('Select at least one UTXO to spend from.');
  }
  const total = selected.reduce((sum, utxo) => sum + utxo.value, 0);
  let fee = Math.ceil(estimateVBytes(selected.length, 2) * feeRate);
  let change = total - amountSats - fee;
  if (change < 0) {
    throw new Error('Selected coins are not enough for that amount and fee.');
  }
  if (change < 546) {
    fee += change;
    change = 0;
    if (total < amountSats + fee) {
      throw new Error('Selected coins are not enough after fees.');
    }
  }
  return { selected, fee, change };
}

export async function planPaymentFromSelectedUtxos(options: {
  wallet: DerivedWallet;
  selected: TaggedUtxo[];
  amountSats: number;
  feeRateSatPerVbyte?: number;
}): Promise<PaymentPlan> {
  const feeRate = options.feeRateSatPerVbyte ?? (await fetchFeeRate(options.wallet.network));
  return buildPaymentPlanFromInputs(options.selected, options.amountSats, feeRate);
}

export function estimateMaxSendFromUtxos(utxos: TaggedUtxo[], feeRate: number): number {
  if (utxos.length === 0) {
    return 0;
  }
  const total = utxos.reduce((sum, utxo) => sum + utxo.value, 0);
  const inputCount = utxos.length;
  let fee = Math.ceil(estimateVBytes(inputCount, 2) * feeRate);
  let amount = total - fee;
  if (amount >= 546) {
    return amount;
  }
  fee = Math.ceil(estimateVBytes(inputCount, 1) * feeRate);
  amount = total - fee;
  return Math.max(0, amount);
}

export async function estimateMaxSendSats(
  wallet: DerivedWallet,
  bounds: WalletScanBounds | number,
  feeRateSatPerVbyte?: number,
): Promise<number> {
  const utxos = (await gatherWalletUtxos(wallet, bounds)).filter((u) => isTxConfirmed(u.status));
  if (utxos.length === 0) {
    return 0;
  }
  const total = utxos.reduce((sum, utxo) => sum + utxo.value, 0);
  const feeRate = feeRateSatPerVbyte ?? (await fetchFeeRate(wallet.network));
  const inputCount = utxos.length;
  let fee = Math.ceil(estimateVBytes(inputCount, 2) * feeRate);
  let amount = total - fee;
  if (amount >= 546) {
    return amount;
  }
  fee = Math.ceil(estimateVBytes(inputCount, 1) * feeRate);
  amount = total - fee;
  return Math.max(0, amount);
}

function settleStonewall(selected: TaggedUtxo[], amountSats: number, feeRate: number): PaymentPlan {
  if (selected.length < 2) {
    throw new Error(
      'Stonewall needs at least two of your coins so the payment does not look like a normal spend. Select another UTXO, or use Efficiency.',
    );
  }
  const total = selected.reduce((sum, utxo) => sum + utxo.value, 0);
  const feeForThree = Math.ceil(estimateVBytes(selected.length, 3) * feeRate);
  const extraForThree = total - amountSats * 2 - feeForThree;
  if (extraForThree >= DUST_SATS) {
    return {
      selected,
      fee: feeForThree,
      change: extraForThree,
      stonewall: { decoySats: amountSats, extraChangeSats: extraForThree },
    };
  }
  const feeForTwo = Math.ceil(estimateVBytes(selected.length, 2) * feeRate);
  const leftover = total - amountSats * 2 - feeForTwo;
  if (leftover < 0) {
    throw new Error(
      'Stonewall pays the recipient and an equal amount back to you. There is not enough for both, plus the fee. Lower the amount or use Efficiency.',
    );
  }
  return {
    selected,
    fee: feeForTwo + leftover,
    change: 0,
    stonewall: { decoySats: amountSats, extraChangeSats: 0 },
  };
}

export async function planStonewallPayment(options: {
  wallet: DerivedWallet;
  scanBounds: WalletScanBounds | number;
  amountSats: number;
  feeRateSatPerVbyte?: number;
  selected?: TaggedUtxo[];
}): Promise<PaymentPlan> {
  const feeRate = options.feeRateSatPerVbyte ?? (await fetchFeeRate(options.wallet.network));
  let selected = options.selected ?? [];
  if (selected.length === 0) {
    const utxos = await gatherWalletUtxos(options.wallet, options.scanBounds);
    if (utxos.length < 2) {
      throw new Error(
        'Stonewall needs at least two coins in this wallet. Use Efficiency for a normal payment.',
      );
    }
    selected = [];
    let total = 0;
    for (const utxo of utxos) {
      selected.push(utxo);
      total += utxo.value;
      if (selected.length < 2) continue;
      const fee = Math.ceil(estimateVBytes(selected.length, 3) * feeRate);
      if (total >= options.amountSats * 2 + fee) break;
    }
  }
  return settleStonewall(selected, options.amountSats, feeRate);
}

export async function planPayment(options: {
  wallet: DerivedWallet;
  scanBounds: WalletScanBounds | number;
  amountSats: number;
  feeRateSatPerVbyte?: number;
}): Promise<PaymentPlan> {
  const utxos = await gatherWalletUtxos(options.wallet, options.scanBounds);
  if (utxos.length === 0) {
    throw new Error('No bitcoin to spend yet.');
  }
  const feeRate = options.feeRateSatPerVbyte ?? (await fetchFeeRate(options.wallet.network));
  let selected: TaggedUtxo[] = [];
  let total = 0;
  let fee = 0;
  for (const utxo of utxos) {
    selected.push(utxo);
    total += utxo.value;
    fee = Math.ceil(estimateVBytes(selected.length, 2) * feeRate);
    if (total >= options.amountSats + fee) break;
  }
  let change = total - options.amountSats - fee;
  if (change < 0) {
    throw new Error('Not enough balance for that amount and fee.');
  }
  if (change < 546) {
    fee += change;
    change = 0;
    if (total < options.amountSats + fee) {
      throw new Error('Not enough balance after fees.');
    }
  }
  return { selected, fee, change };
}

export async function previewSendFee(options: {
  wallet: DerivedWallet;
  scanBounds: WalletScanBounds | number;
  amountSats: number;
  feeRateSatPerVbyte: number;
  selectedUtxos?: TaggedUtxo[];
  stonewall?: boolean;
}): Promise<{ feeSats: number; inputCount: number } | null> {
  try {
    const plan = options.stonewall
      ? await planStonewallPayment({
          wallet: options.wallet,
          scanBounds: options.scanBounds,
          amountSats: options.amountSats,
          feeRateSatPerVbyte: options.feeRateSatPerVbyte,
          selected: options.selectedUtxos,
        })
      : options.selectedUtxos && options.selectedUtxos.length > 0
        ? await planPaymentFromSelectedUtxos({
            wallet: options.wallet,
            selected: options.selectedUtxos,
            amountSats: options.amountSats,
            feeRateSatPerVbyte: options.feeRateSatPerVbyte,
          })
        : await planPayment({
            wallet: options.wallet,
            scanBounds: options.scanBounds,
            amountSats: options.amountSats,
            feeRateSatPerVbyte: options.feeRateSatPerVbyte,
          });
    return { feeSats: plan.fee, inputCount: plan.selected.length };
  } catch {
    return null;
  }
}

/** BIP125 opt-in replace-by-fee sequence (nSequence = 0xfffffffd). */
export const RBF_SEQUENCE = 0xfffffffd;

export function paymentInputSequence(enableRbf: boolean | undefined): number {
  return enableRbf !== false ? RBF_SEQUENCE : btc.DEFAULT_SEQUENCE;
}

function shuffleOutputs<T>(items: T[]): T[] {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = randomBytes(1)[0] % (index + 1);
    const current = copy[index];
    copy[index] = copy[swap];
    copy[swap] = current;
  }
  return copy;
}

export function buildPaymentTransaction(options: {
  wallet: DerivedWallet;
  to: string;
  amountSats: number;
  plan: PaymentPlan;
  changeIndex?: number;
  stonewallDecoyIndex?: number;
  enableRbf?: boolean;
}): btc.Transaction {
  const params = chainParams(options.wallet.network);
  const { selected, change, stonewall } = options.plan;
  if (stonewall && options.stonewallDecoyIndex == null) {
    throw new Error('Stonewall return address is missing.');
  }
  if (change > 0 && options.changeIndex == null) {
    throw new Error('Change address index is missing.');
  }
  const sequence = paymentInputSequence(options.enableRbf);

  const tx = new btc.Transaction();
  for (const utxo of selected) {
    const key = deriveAddressKey(options.wallet, utxo);
    tx.addInput({
      txid: hex.decode(utxo.txid),
      index: utxo.vout,
      sequence,
      witnessUtxo: {
        script: key.script,
        amount: BigInt(utxo.value),
      },
    });
  }
  if (stonewall) {
    const decoyKey = deriveChangeKey(options.wallet, options.stonewallDecoyIndex!);
    const outputs: { address: string; value: bigint }[] = [
      { address: options.to, value: BigInt(options.amountSats) },
      { address: decoyKey.address, value: BigInt(stonewall.decoySats) },
    ];
    if (change > 0) {
      const changeKey = deriveChangeKey(options.wallet, options.changeIndex!);
      outputs.push({ address: changeKey.address, value: BigInt(change) });
    }
    for (const output of shuffleOutputs(outputs)) {
      tx.addOutputAddress(output.address, output.value, params);
    }
    return tx;
  }
  tx.addOutputAddress(options.to, BigInt(options.amountSats), params);
  if (change > 0) {
    const changeKey = deriveChangeKey(options.wallet, options.changeIndex!);
    tx.addOutputAddress(changeKey.address, BigInt(change), params);
  }
  return tx;
}

export function signPaymentTransaction(
  wallet: DerivedWallet,
  tx: btc.Transaction,
  selected: TaggedUtxo[],
): string {
  for (let i = 0; i < selected.length; i += 1) {
    const key = deriveAddressKey(wallet, selected[i]);
    tx.signIdx(key.privateKey, i);
  }
  tx.finalize();
  return hex.encode(tx.extract());
}

export async function buildAndSignPayment(options: {
  wallet: DerivedWallet;
  to: string;
  amountSats: number;
  plan: PaymentPlan;
  changeIndex?: number;
  stonewallDecoyIndex?: number;
  enableRbf?: boolean;
}): Promise<string> {
  const tx = buildPaymentTransaction(options);
  return signPaymentTransaction(options.wallet, tx, options.plan.selected);
}

export async function broadcastTx(network: BitcoinNetwork, rawHex: string): Promise<string> {
  return mempoolApi<string>(network, '/tx', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: rawHex,
  });
}

export function satsToBtc(sats: number): string {
  return (sats / 100_000_000).toFixed(8).replace(/0+$/, '').replace(/\.$/, '');
}

export type BalanceFormatUnit = 'btc' | 'sats';

export function formatBalance(sats: number, unit: BalanceFormatUnit, coinLabel: string): string {
  if (unit === 'sats') {
    return `${sats.toLocaleString('en-US')} sats`;
  }
  return `${satsToBtc(sats)} ${coinLabel}`;
}

export function btcToSats(value: string): number {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{0,8})?$/.test(trimmed)) {
    throw new Error('Amount must be bitcoin with up to 8 decimals.');
  }
  const [whole, frac = ''] = trimmed.split('.');
  const fracPadded = (frac + '00000000').slice(0, 8);
  return Number(whole) * 100_000_000 + Number(fracPadded);
}

export function netWalletTxSats(tx: ChainTx, addresses: Set<string>): number {
  const incoming = tx.vout
    .filter((out) => out.scriptpubkey_address && addresses.has(out.scriptpubkey_address))
    .reduce((sum, out) => sum + out.value, 0);
  const outgoing = tx.vin
    .filter((input) => input.prevout?.scriptpubkey_address && addresses.has(input.prevout.scriptpubkey_address))
    .reduce((sum, input) => sum + (input.prevout?.value ?? 0), 0);
  return incoming - outgoing;
}
