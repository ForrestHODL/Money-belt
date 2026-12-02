import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  createStrongBoxKey,
  deleteStrongBoxKey,
  getStrongBoxStatus,
  strongBoxDecrypt,
  strongBoxEncrypt,
  type StrongBoxStatus,
} from '@/modules/strongbox-vault';
import {
  deriveWallet,
  deriveReceiveKey,
  fetchAddressSummary,
  addressHasActivity,
  type DerivedWallet,
  type WalletScanBounds,
} from '@/services/bitcoin';
import type { BitcoinNetwork } from '@/services/network';
import {
  aesGcmDecrypt,
  aesGcmEncrypt,
  b64ToPacked,
  bytesToUtf8,
  derivePinKey,
  packedToB64,
  randomKey32,
  randomSalt,
  rsaPkcs1Encrypt,
  stripPkcs1Type2,
  utf8ToBytes,
} from '@/services/cryptoWrap';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes } from '@/services/bytes';
import { enrollYubiKeyRsa, yubiDecrypt } from '@/services/yubikeyPiv';

const VAULT_KEY = 'pocket.bitcoin.vault.v1';
const LEGACY_VAULT_KEY = 'pocket.bitcoin.vault.v1';
/** Wrong app PINs (unlock or send) before the on-device vault is destroyed. */
export const MAX_APP_PIN_FAILURES = 8;

function defaultChainState(): NetworkChainState {
  return { activeReceiveIndex: 0, watchThroughIndex: 1, changeThroughIndex: 0 };
}

/** Exported for address discovery service. */
export function defaultChainStateForSync(): NetworkChainState {
  return defaultChainState();
}

export function chainState(record: VaultRecord, network: BitcoinNetwork): NetworkChainState {
  const raw = record.chain[network];
  return {
    activeReceiveIndex: raw.activeReceiveIndex ?? 0,
    watchThroughIndex: Math.max(raw.watchThroughIndex ?? 1, 1),
    changeThroughIndex: Math.max(raw.changeThroughIndex ?? 0, 0),
  };
}

function normalizeChain(record: VaultRecord): Record<BitcoinNetwork, NetworkChainState> {
  if (record.chain?.testnet && record.chain?.mainnet) {
    return {
      testnet: {
        activeReceiveIndex: record.chain.testnet.activeReceiveIndex ?? 0,
        watchThroughIndex: Math.max(record.chain.testnet.watchThroughIndex ?? 1, 1),
        changeThroughIndex: Math.max(record.chain.testnet.changeThroughIndex ?? 0, 0),
      },
      mainnet: {
        activeReceiveIndex: record.chain.mainnet.activeReceiveIndex ?? 0,
        watchThroughIndex: Math.max(record.chain.mainnet.watchThroughIndex ?? 1, 1),
        changeThroughIndex: Math.max(record.chain.mainnet.changeThroughIndex ?? 0, 0),
      },
    };
  }
  const legacyNetwork: BitcoinNetwork =
    record.network === 'mainnet' ? 'mainnet' : 'testnet';
  const legacyIndex =
    typeof record.activeReceiveIndex === 'number'
      ? record.activeReceiveIndex
      : typeof record.receiveIndex === 'number'
        ? record.receiveIndex
        : 0;
  const legacyWatch =
    typeof record.watchThroughIndex === 'number'
      ? record.watchThroughIndex
      : typeof record.nextReceiveIndex === 'number'
        ? record.nextReceiveIndex
        : legacyIndex + 1;
  const legacyState: NetworkChainState = {
    activeReceiveIndex: legacyIndex,
    watchThroughIndex: Math.max(legacyWatch, legacyIndex + 1),
    changeThroughIndex: 0,
  };
  return {
    testnet: legacyNetwork === 'testnet' ? legacyState : defaultChainState(),
    mainnet: legacyNetwork === 'mainnet' ? legacyState : defaultChainState(),
  };
}

export type NetworkChainState = {
  activeReceiveIndex: number;
  /** External receive indices to scan for UTXOs (0 .. watchThroughIndex - 1). */
  watchThroughIndex: number;
  /** Next BIP84 internal change index (`m/…/1/k`). */
  changeThroughIndex: number;
};

export type VaultRecord = {
  version: 1;
  /** @deprecated Login picks network; use `chain` for per-network indices. */
  network?: 'testnet' | 'mainnet';
  chain: Record<BitcoinNetwork, NetworkChainState>;
  pinSaltHex: string;
  seedCipherB64: string;
  yubiWrappedB64: string;
  yubiSlot: number;
  yubiModulusHex: string;
  yubiExponentHex: string;
  receiveIndex?: number;
  /** @deprecated Use chain[network].activeReceiveIndex */
  activeReceiveIndex?: number;
  /** @deprecated Use chain[network].watchThroughIndex */
  watchThroughIndex?: number;
  /** @deprecated Migrated into activeReceiveIndex / watchThroughIndex. */
  nextReceiveIndex?: number;
  createdAt: string;
  failedUnlocks: number;
  yubiBound?: boolean;
  strongBoxBound?: boolean;
  testingSkip?: boolean;
};

export function vaultUsesYubi(record: VaultRecord | null | undefined): boolean {
  if (!record) return false;
  if (record.yubiBound === false) return false;
  if (record.yubiBound === true) return true;
  if (record.testingSkip) return false;
  return record.yubiSlot > 0;
}

export function vaultUsesStrongBox(record: VaultRecord | null | undefined): boolean {
  if (!record) return false;
  if (record.strongBoxBound === false) return false;
  if (record.strongBoxBound === true) return true;
  if (record.testingSkip) return false;
  return true;
}

/** In-memory spend gate: wrong PIN blocks send without re-tapping YubiKey. */
function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) diff |= left[index] ^ right[index];
  return diff === 0;
}

export function mintSpendPinVerifier(appPin: string, record: VaultRecord): Uint8Array {
  const normalized = appPin.replace(/\D/g, '');
  const pinKey = derivePinKey(normalized, hexToBytes(record.pinSaltHex));
  const digest = sha256(pinKey);
  pinKey.fill(0);
  return digest;
}

export function assertSpendPin(appPin: string, record: VaultRecord, verifier: Uint8Array): void {
  const normalized = appPin.replace(/\D/g, '');
  if (!/^\d{6,12}$/.test(normalized)) {
    throw new Error('App PIN must be 6 to 12 digits.');
  }
  const candidate = mintSpendPinVerifier(normalized, record);
  try {
    if (!bytesEqual(candidate, verifier)) {
      throw new Error('Wrong app PIN.');
    }
  } finally {
    candidate.fill(0);
  }
}

export async function assertSpendPinWithFailureLimit(
  appPin: string,
  record: VaultRecord,
  verifier: Uint8Array,
): Promise<void> {
  try {
    assertSpendPin(appPin, record, verifier);
  } catch (error) {
    if (error instanceof Error && error.message === 'Wrong app PIN.') {
      return registerPinFailure('Wrong app PIN.');
    }
    throw error;
  }
}

export function vaultWasWipedMessage(message: string): boolean {
  return /vault was wiped|no vault is enrolled|no vault remains/i.test(message);
}

export function vaultProtectionSummary(record: VaultRecord | null | undefined): string {
  if (!record) return 'Unknown vault';
  const layers = ['App PIN'];
  if (vaultUsesStrongBox(record)) layers.push('StrongBox');
  if (vaultUsesYubi(record)) layers.push('YubiKey PIV');
  const base = layers.join(' · ');
  return record.testingSkip ? `${base} (testing)` : base;
}

export function isLikelyEmulator(): boolean {
  if (Platform.OS !== 'android') return false;
  const constants = Platform.constants as {
    Brand?: string;
    Model?: string;
    Fingerprint?: string;
  };
  const model = constants.Model ?? '';
  const fingerprint = constants.Fingerprint ?? '';
  return (
    /sdk_gphone|Android SDK built for x86|Emulator/i.test(model) ||
    /generic|emulator|sdk_gphone/i.test(fingerprint)
  );
}

function isPinDecryptionFailure(error: unknown): boolean {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    message.includes('invalid tag') ||
    message.includes('authentication') ||
    message.includes('ghash') ||
    message.includes('unable to authenticate') ||
    message.includes('bad decrypt')
  );
}

function emulatorVaultHint(): string {
  return ' This build enrolls only with StrongBox and a YubiKey. Use a physical phone.';
}

export function isAndroid(): boolean {
  return Platform.OS === 'android';
}

export function strongBoxStatus(): StrongBoxStatus {
  return getStrongBoxStatus();
}

function requireProvenStrongBox(status: StrongBoxStatus): StrongBoxStatus {
  if (!status.strongBoxKey || status.probePassed === false) {
    throw new Error(
      status.error ||
        `StrongBox was not proven. Keystore reported ${status.securityLevelName || 'no hardware level'}. TEE-only or software keys are rejected.`,
    );
  }
  return status;
}

export async function probeStrongBox(): Promise<StrongBoxStatus> {
  return requireProvenStrongBox(await createStrongBoxKey());
}

export async function loadVault(): Promise<VaultRecord | null> {
  let raw = await AsyncStorage.getItem(VAULT_KEY);
  if (!raw) {
    raw = await AsyncStorage.getItem(LEGACY_VAULT_KEY);
    if (raw) {
      await AsyncStorage.setItem(VAULT_KEY, raw);
      await AsyncStorage.removeItem(LEGACY_VAULT_KEY);
    }
  }
  if (!raw) return null;
  const parsed = JSON.parse(raw) as VaultRecord & {
    network?: VaultRecord['network'];
    activeReceiveIndex?: number;
    watchThroughIndex?: number;
    nextReceiveIndex?: number;
    receiveIndex?: number;
    chain?: VaultRecord['chain'];
  };
  parsed.chain = normalizeChain(parsed);
  for (const network of ['testnet', 'mainnet'] as const) {
    const state = chainState(parsed, network);
    parsed.chain[network] = {
      ...state,
      watchThroughIndex: Math.max(state.watchThroughIndex, state.activeReceiveIndex + 1),
      changeThroughIndex: state.changeThroughIndex,
    };
  }
  return parsed;
}

async function saveVault(record: VaultRecord) {
  await AsyncStorage.setItem(VAULT_KEY, JSON.stringify(record));
}

export async function getWatchThroughIndex(network: BitcoinNetwork): Promise<number> {
  const record = await loadVault();
  if (!record) return 1;
  return chainState(record, network).watchThroughIndex;
}

export async function getWalletScanBounds(network: BitcoinNetwork): Promise<WalletScanBounds> {
  const record = await loadVault();
  if (!record) {
    return { externalThrough: 1, internalThrough: 0 };
  }
  const state = chainState(record, network);
  return {
    externalThrough: state.watchThroughIndex,
    internalThrough: state.changeThroughIndex,
  };
}

/** @deprecated Alias for watchThroughIndex. */
export async function getUsedReceiveCount(network: BitcoinNetwork): Promise<number> {
  return getWatchThroughIndex(network);
}

export async function getActiveReceiveIndex(network: BitcoinNetwork): Promise<number> {
  const record = await loadVault();
  return record?.chain[network].activeReceiveIndex ?? 0;
}

export async function getActiveReceiveKey(wallet: DerivedWallet) {
  const index = await getActiveReceiveIndex(wallet.network);
  return deriveReceiveKey(wallet, index);
}

/**
 * After chain refresh: bump the receive pointer past any address that already saw a payment.
 */
export async function advanceReceiveIfFunded(wallet: DerivedWallet): Promise<boolean> {
  const record = await loadVault();
  if (!record) return false;
  const network = wallet.network;
  const state = chainState(record, network);

  let index = state.activeReceiveIndex;
  const batchSize = 6;
  while (index < 2000) {
    const size = Math.min(batchSize, 2000 - index);
    const results = await Promise.all(
      Array.from({ length: size }, async (_, offset) => {
        const idx = index + offset;
        const { address } = deriveReceiveKey(wallet, idx);
        try {
          const summary = await fetchAddressSummary(wallet.network, address);
          return { idx, summary, offline: false as const };
        } catch {
          return { idx, summary: null, offline: true as const };
        }
      }),
    );
    if (results.some((row) => row.offline)) {
      break;
    }
    let stop = false;
    for (const row of results) {
      if (!addressHasActivity(row.summary!)) {
        index = row.idx;
        stop = true;
        break;
      }
      index = row.idx + 1;
    }
    if (stop) break;
  }

  if (index === state.activeReceiveIndex) {
    return false;
  }

  record.chain[network] = {
    ...state,
    activeReceiveIndex: index,
    watchThroughIndex: Math.max(state.watchThroughIndex, index + 1),
  };
  await saveVault(record);
  return true;
}

export async function peekNextChangeIndex(network: BitcoinNetwork): Promise<number> {
  const record = await loadVault();
  if (!record) return 0;
  return chainState(record, network).changeThroughIndex;
}

/** Next BIP84 internal change index (`m/84'/0'/0'/1/k`). */
export async function allocateChangeIndex(network: BitcoinNetwork): Promise<number> {
  const record = await loadVault();
  if (!record) {
    throw new Error('No vault is enrolled on this phone.');
  }
  const state = chainState(record, network);
  const index = state.changeThroughIndex;
  if (index >= 2000) {
    throw new Error('Internal change index limit reached.');
  }
  record.chain[network] = {
    ...state,
    changeThroughIndex: index + 1,
  };
  await saveVault(record);
  return index;
}

export async function getChangeScanCount(network: BitcoinNetwork): Promise<number> {
  const record = await loadVault();
  if (!record) return 0;
  return chainState(record, network).changeThroughIndex;
}

/** User chose the next unused receive address without waiting for a payment. */
export async function bumpActiveReceiveIndex(network: BitcoinNetwork): Promise<number> {
  const record = await loadVault();
  if (!record) {
    throw new Error('No vault is enrolled on this phone.');
  }
  const state = chainState(record, network);
  const next = state.activeReceiveIndex + 1;
  if (next >= 2000) {
    throw new Error('Receive address index limit reached.');
  }
  record.chain[network] = {
    ...state,
    activeReceiveIndex: next,
    watchThroughIndex: Math.max(state.watchThroughIndex, next + 1),
  };
  await saveVault(record);
  return next;
}

export async function reloadVaultRecord(): Promise<VaultRecord | null> {
  return loadVault();
}

export async function destroyVault() {
  await AsyncStorage.removeItem(VAULT_KEY);
  try {
    await deleteStrongBoxKey();
  } catch {
    // The wrapping key may already be missing.
  }
}

export async function enrollVault(options: {
  appPin: string;
  pivPin?: string;
  mnemonic: string;
  network: 'testnet' | 'mainnet';
  /** PIN-only vault. Honored only when this process looks like an Android emulator. */
  emulatorSkip?: boolean;
}): Promise<DerivedWallet> {
  if (options.network !== 'mainnet') {
    throw new Error('This wallet only supports Bitcoin mainnet.');
  }
  if (!isAndroid()) {
    throw new Error('Enrollment requires the Android APK.');
  }
  if (options.emulatorSkip && !isLikelyEmulator()) {
    throw new Error('Hardware skip is only available on the Android emulator.');
  }
  if (!/^\d{6,12}$/.test(options.appPin.replace(/\D/g, ''))) {
    throw new Error('App PIN must be 6 to 12 digits.');
  }

  const appPin = options.appPin.replace(/\D/g, '');
  const emulatorSkip = options.emulatorSkip === true;

  let yubi: Awaited<ReturnType<typeof enrollYubiKeyRsa>> | null = null;
  if (!emulatorSkip) {
    if (!options.pivPin || !/^\d{4,8}$/.test(options.pivPin.replace(/\D/g, ''))) {
      throw new Error('YubiKey PIV PIN must be 4 to 8 digits.');
    }
    const status = await createStrongBoxKey();
    try {
      requireProvenStrongBox(status);
    } catch (error) {
      await deleteStrongBoxKey();
      throw error;
    }
    yubi = await enrollYubiKeyRsa({ pivPin: options.pivPin.replace(/\D/g, '') });
  }

  const kek = randomKey32();
  const pinSalt = randomSalt();
  const pinKey = derivePinKey(appPin, pinSalt);
  const phraseBytes = utf8ToBytes(options.mnemonic);
  const seedCipher = aesGcmEncrypt(kek, phraseBytes);
  phraseBytes.fill(0);
  const pinWrapped = aesGcmEncrypt(pinKey, kek);
  let wrapped = packedToB64(pinWrapped);
  if (yubi) {
    wrapped = await strongBoxEncrypt(wrapped);
    wrapped = packedToB64(
      rsaPkcs1Encrypt(yubi.modulusHex, yubi.exponentHex, b64ToPacked(wrapped)),
    );
  }

  const record: VaultRecord = {
    version: 1,
    chain: {
      testnet: defaultChainState(),
      mainnet: defaultChainState(),
    },
    pinSaltHex: bytesToHex(pinSalt),
    seedCipherB64: packedToB64(seedCipher),
    yubiWrappedB64: wrapped,
    yubiSlot: yubi?.slot ?? 0,
    yubiModulusHex: yubi?.modulusHex ?? '',
    yubiExponentHex: yubi?.exponentHex ?? '',
    createdAt: new Date().toISOString(),
    failedUnlocks: 0,
    yubiBound: Boolean(yubi),
    strongBoxBound: Boolean(yubi),
    testingSkip: emulatorSkip,
  };
  await saveVault(record);
  kek.fill(0);
  pinKey.fill(0);
  return deriveWallet(options.mnemonic, options.network);
}

async function registerPinFailure(detail: string): Promise<never> {
  const record = await loadVault();
  if (!record) {
    throw new Error(`${detail} No vault remains on this device. Import the phrase again.`);
  }
  record.failedUnlocks += 1;
  if (record.failedUnlocks >= MAX_APP_PIN_FAILURES) {
    await destroyVault();
    throw new Error(
      `${detail} Too many wrong app PINs. Local vault was wiped. Import the phrase again.`,
    );
  }
  await saveVault(record);
  throw new Error(
    `${detail} ${MAX_APP_PIN_FAILURES - record.failedUnlocks} attempt${
      MAX_APP_PIN_FAILURES - record.failedUnlocks === 1 ? '' : 's'
    } left before the local vault is wiped.`,
  );
}

export async function unlockVault(options: {
  appPin: string;
  pivPin?: string;
  network: BitcoinNetwork;
}): Promise<DerivedWallet> {
  const record = await loadVault();
  if (!record) {
    throw new Error('No vault is enrolled on this phone.');
  }
  const appPin = options.appPin.replace(/\D/g, '');
  if (!/^\d{6,12}$/.test(appPin)) {
    throw new Error('App PIN must be 6 to 12 digits.');
  }
  try {
    let payload = record.yubiWrappedB64;
    if (vaultUsesYubi(record)) {
      if (!options.pivPin) {
        throw new Error('YubiKey PIV PIN is required for this vault.');
      }
      const decrypted = await yubiDecrypt({
        pivPin: options.pivPin,
        slot: record.yubiSlot,
        ciphertext: b64ToPacked(payload),
      });
      payload = packedToB64(stripPkcs1Type2(decrypted));
    }
    if (vaultUsesStrongBox(record)) {
      payload = await strongBoxDecrypt(payload);
    }
    const pinWrapped = b64ToPacked(payload);
    const pinKey = derivePinKey(appPin, hexToBytes(record.pinSaltHex));
    const kek = aesGcmDecrypt(pinKey, pinWrapped);
    const mnemonic = bytesToUtf8(aesGcmDecrypt(kek, b64ToPacked(record.seedCipherB64)));
    pinKey.fill(0);
    kek.fill(0);
    record.failedUnlocks = 0;
    await saveVault(record);
    return deriveWallet(mnemonic, options.network);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unlock failed.';
    if (isPinDecryptionFailure(error)) {
      return registerPinFailure('Incorrect app PIN.');
    }
    if (/decrypt|cipher|tag|auth|mac/i.test(detail) && !/strongbox|yubi|nfc|piv/i.test(detail)) {
      return registerPinFailure('Incorrect app PIN.');
    }
    if (/strongbox|wrapping key is missing|security level|tee-only|not strongbox/i.test(detail)) {
      throw new Error(
        `${detail}${isLikelyEmulator() ? emulatorVaultHint() : ' Wipe the local vault and import the phrase again.'}`,
      );
    }
    if (vaultUsesYubi(record) && /yubi|nfc|piv|tag was lost/i.test(detail)) {
      throw new Error(detail);
    }
    throw new Error(detail);
  }
}

/** BIP44 / BIP84 gap limit for external receive discovery. */
export const ADDRESS_GAP_LIMIT = 20;

async function syncExternalAddressGap(wallet: DerivedWallet): Promise<boolean> {
  const record = await loadVault();
  if (!record) return false;
  const network = wallet.network;
  const prior = chainState(record, network);

  let index = 0;
  let gap = 0;
  while (index < 2000 && gap < ADDRESS_GAP_LIMIT) {
    const batchSize = Math.min(6, 2000 - index);
    const summaries = await Promise.all(
      Array.from({ length: batchSize }, (_, offset) => {
        const { address } = deriveReceiveKey(wallet, index + offset);
        return fetchAddressSummary(wallet.network, address);
      }),
    );
    for (const summary of summaries) {
      if (addressHasActivity(summary)) {
        gap = 0;
      } else {
        gap += 1;
      }
      index += 1;
      if (gap >= ADDRESS_GAP_LIMIT) break;
    }
  }

  let active = prior.activeReceiveIndex;
  while (active < index) {
    const size = Math.min(6, index - active);
    const summaries = await Promise.all(
      Array.from({ length: size }, (_, offset) => {
        const { address } = deriveReceiveKey(wallet, active + offset);
        return fetchAddressSummary(wallet.network, address);
      }),
    );
    let stop = false;
    for (let offset = 0; offset < summaries.length; offset += 1) {
      if (!addressHasActivity(summaries[offset])) {
        active += offset;
        stop = true;
        break;
      }
      active += 1;
    }
    if (stop) break;
  }

  const watchThroughIndex = Math.max(prior.watchThroughIndex, index);
  const next: NetworkChainState = {
    ...prior,
    activeReceiveIndex: active,
    watchThroughIndex,
  };

  if (
    next.activeReceiveIndex === prior.activeReceiveIndex &&
    next.watchThroughIndex === prior.watchThroughIndex
  ) {
    return false;
  }

  record.chain[network] = next;
  await saveVault(record);
  return true;
}

export async function syncAddressDiscovery(wallet: DerivedWallet): Promise<boolean> {
  return syncExternalAddressGap(wallet);
}
