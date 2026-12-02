import { Platform } from 'react-native';
import { randomBytes } from '@noble/hashes/utils';
import {
  aesEcbDecrypt,
  aesEcbEncrypt,
  tripleDesEcbDecrypt,
  tripleDesEcbEncrypt,
} from '@/services/cryptoWrap';
import { bytesToHex, hexToBytes } from '@/services/bytes';

const PIV_SELECT_APDU = [
  0x00, 0xa4, 0x04, 0x00, 0x0b, 0xa0, 0x00, 0x00, 0x03, 0x08, 0x00, 0x00, 0x10,
  0x00, 0x01, 0x00, 0x00,
];
const SLOT_RETIRED_1 = 0x82;
const ALG_RSA2048 = 0x07;
const DEFAULT_MGMT_KEY_HEX = '010203040506070801020304050607080102030405060708';
const SCAN_TIMEOUT_MESSAGE = 'NFC_SCAN_TIMEOUT';

export type PivScanStatus =
  | 'piv-found'
  | 'piv-not-found'
  | 'nfc-unavailable'
  | 'nfc-disabled'
  | 'native-build-required'
  | 'platform-unavailable'
  | 'scan-timeout'
  | 'scan-error';

export interface PivScanResult {
  status: PivScanStatus;
  message: string;
}

export type YubiPublicKey = {
  slot: number;
  modulusHex: string;
  exponentHex: string;
};

type NfcManager = typeof import('react-native-nfc-manager').default;

type IsoSession = {
  transceive: (apdu: number[]) => Promise<number[]>;
};

function encodeLength(length: number): number[] {
  if (length < 0x80) return [length];
  if (length < 0x100) return [0x81, length];
  return [0x82, (length >> 8) & 0xff, length & 0xff];
}

function encodeTlv(tag: number, value: number[]): number[] {
  return [tag, ...encodeLength(value.length), ...value];
}

function readLength(data: number[], offset: number): { length: number; size: number } {
  const first = data[offset];
  if (first < 0x80) return { length: first, size: 1 };
  if (first === 0x81) return { length: data[offset + 1], size: 2 };
  if (first === 0x82) return { length: (data[offset + 1] << 8) | data[offset + 2], size: 3 };
  throw new Error('Unsupported TLV length.');
}

function findTlv(data: number[], tag: number): number[] {
  let offset = 0;
  while (offset < data.length) {
    const currentTag = data[offset];
    const { length, size } = readLength(data, offset + 1);
    const start = offset + 1 + size;
    const value = data.slice(start, start + length);
    if (currentTag === tag) return value;
    offset = start + length;
  }
  throw new Error(`TLV tag 0x${tag.toString(16)} was not found.`);
}

function statusWord(response: number[]): number {
  if (response.length < 2) return 0;
  return (response[response.length - 2] << 8) | response[response.length - 1];
}

function body(response: number[]): number[] {
  return response.slice(0, -2);
}

function padPin(pin: string): number[] {
  const trimmed = pin.trim();
  if (!/^\d{4,8}$/.test(trimmed)) {
    throw new Error('YubiKey PIV PIN must be 4 to 8 digits.');
  }
  const bytes = [...trimmed].map((char) => char.charCodeAt(0));
  while (bytes.length < 8) bytes.push(0xff);
  return bytes;
}

async function loadNfc(): Promise<{ manager: NfcManager; nfc: typeof import('react-native-nfc-manager') }> {
  if (Platform.OS !== 'android') {
    throw new Error('NFC key scanning is available in the Android build only.');
  }
  try {
    const nfc = await import('react-native-nfc-manager');
    return { manager: nfc.default, nfc };
  } catch {
    throw new Error(
      'This app build does not include native NFC support. Rebuild the Android app with the NFC module.',
    );
  }
}

async function sendApdu(session: IsoSession, apdu: number[]): Promise<number[]> {
  let response = await session.transceive(apdu);
  let sw = statusWord(response);
  let payload = body(response);
  while ((sw & 0xff00) === 0x6100) {
    const rest = await session.transceive([0x00, 0xc0, 0x00, 0x00, sw & 0xff]);
    payload = payload.concat(body(rest));
    sw = statusWord(rest);
    response = payload.concat(rest.slice(-2));
  }
  return payload.concat([sw >> 8, sw & 0xff]);
}

function requireSuccess(response: number[], context: string): number[] {
  const sw = statusWord(response);
  if (sw === 0x9000) return body(response);
  if ((sw & 0xfff0) === 0x63c0) {
    throw new Error(`${context}: wrong PIN, ${sw & 0x0f} retries left.`);
  }
  if (sw === 0x6982) {
    throw new Error(`${context}: security condition not satisfied. Check the PIN or management key.`);
  }
  if (sw === 0x6983) {
    throw new Error(`${context}: PIN is locked.`);
  }
  throw new Error(`${context}: YubiKey status 0x${sw.toString(16)}.`);
}

async function withIsoDep<T>(work: (session: IsoSession) => Promise<T>): Promise<T> {
  const { manager, nfc } = await loadNfc();
  let technologyRequested = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    await manager.start();
    const supported = await manager.isSupported(nfc.NfcTech.IsoDep);
    if (!supported) {
      throw new Error('This phone does not expose a supported NFC reader.');
    }
    const enabled = await manager.isEnabled();
    if (!enabled) {
      throw new Error('Turn on NFC in Android settings, then try again.');
    }
    technologyRequested = true;
    await Promise.race([
      manager.requestTechnology(nfc.NfcTech.IsoDep),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(SCAN_TIMEOUT_MESSAGE)), 45_000);
      }),
    ]);
    if (typeof manager.setTimeout === 'function') {
      await manager.setTimeout(15_000);
    }
    const session: IsoSession = {
      transceive: async (apdu) => {
        const bytes = await manager.isoDepHandler.transceive(apdu);
        return Array.from(bytes);
      },
    };
    requireSuccess(await sendApdu(session, PIV_SELECT_APDU), 'Select PIV applet');
    return await work(session);
  } catch (error) {
    if (error instanceof Error && error.message === SCAN_TIMEOUT_MESSAGE) {
      throw new Error('No key was read. Hold the YubiKey near the phone and retry.');
    }
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    if (technologyRequested) {
      try {
        await manager.cancelTechnologyRequest();
      } catch {
        // Session may already have ended.
      }
    }
  }
}

async function verifyPin(session: IsoSession, pin: string) {
  const apdu = [0x00, 0x20, 0x00, 0x80, 0x08, ...padPin(pin)];
  requireSuccess(await sendApdu(session, apdu), 'Verify PIV PIN');
}

function parseGenerateResponse(data: number[]): YubiPublicKey {
  const envelope = data[0] === 0x7f && data[1] === 0x49 ? findTlvNested749(data) : data;
  const modulus = findTlv(envelope, 0x81);
  const exponent = findTlv(envelope, 0x82);
  return {
    slot: SLOT_RETIRED_1,
    modulusHex: bytesToHex(Uint8Array.from(modulus)),
    exponentHex: bytesToHex(Uint8Array.from(exponent)),
  };
}

function findTlvNested749(data: number[]): number[] {
  if (data[0] !== 0x7f || data[1] !== 0x49) {
    throw new Error('YubiKey did not return an RSA public key.');
  }
  const { length, size } = readLength(data, 2);
  return data.slice(2 + size, 2 + size + length);
}

type ManagementCipher = {
  alg: number;
  name: string;
  decrypt: (key: Uint8Array, block: Uint8Array) => Uint8Array;
  encrypt: (key: Uint8Array, block: Uint8Array) => Uint8Array;
};

const MANAGEMENT_CIPHERS: Record<number, ManagementCipher> = {
  0x03: { alg: 0x03, name: '3DES', decrypt: tripleDesEcbDecrypt, encrypt: tripleDesEcbEncrypt },
  0x08: { alg: 0x08, name: 'AES-128', decrypt: aesEcbDecrypt, encrypt: aesEcbEncrypt },
  0x0a: { alg: 0x0a, name: 'AES-192', decrypt: aesEcbDecrypt, encrypt: aesEcbEncrypt },
  0x0c: { alg: 0x0c, name: 'AES-256', decrypt: aesEcbDecrypt, encrypt: aesEcbEncrypt },
};

function managementKeyLength(alg: number): number | null {
  if (alg === 0x08) return 16;
  if (alg === 0x03 || alg === 0x0a) return 24;
  if (alg === 0x0c) return 32;
  return null;
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) diff |= left[index] ^ right[index];
  return diff === 0;
}

async function readManagementKeyAlgorithm(session: IsoSession): Promise<number | null> {
  try {
    const response = await sendApdu(session, [0x00, 0xf7, 0x00, 0x9b, 0x00]);
    if (statusWord(response) !== 0x9000) return null;
    const algorithm = findTlv(body(response), 0x01);
    return algorithm.length > 0 ? algorithm[0] : null;
  } catch {
    return null;
  }
}

async function authenticateManagementKey(session: IsoSession, managementKeyHex: string) {
  const keyBytes = hexToBytes(managementKeyHex.replace(/\s+/g, ''));
  const reported = await readManagementKeyAlgorithm(session);
  const reportedLength = reported == null ? null : managementKeyLength(reported);
  if (reportedLength != null && keyBytes.length !== reportedLength) {
    throw new Error(
      'This YubiKey is not using the factory PIV management key. Reset the PIV application in YubiKey Manager, then try again.',
    );
  }
  // A 24-byte default key is 3DES before firmware 5.7 and AES-192 after a PIV reset on 5.7+.
  const attempts: ManagementCipher[] =
    reported != null && MANAGEMENT_CIPHERS[reported] && reportedLength === keyBytes.length
      ? [MANAGEMENT_CIPHERS[reported]]
      : keyBytes.length === 24
        ? [MANAGEMENT_CIPHERS[0x0a], MANAGEMENT_CIPHERS[0x03]]
        : keyBytes.length === 16
          ? [MANAGEMENT_CIPHERS[0x08]]
          : keyBytes.length === 32
            ? [MANAGEMENT_CIPHERS[0x0c]]
            : [];
  if (attempts.length === 0) {
    throw new Error('PIV management key must be 16, 24, or 32 bytes.');
  }

  let lastError: Error | null = null;
  for (const attempt of attempts) {
    try {
      // Le is required. Without it the card rejects the witness request with 6A80.
      const witnessResponse = await sendApdu(session, [
        0x00, 0x87, attempt.alg, 0x9b, 0x04, 0x7c, 0x02, 0x80, 0x00, 0x00,
      ]);
      const template = requireSuccess(witnessResponse, `PIV management-key challenge (${attempt.name})`);
      const witness = Uint8Array.from(findTlv(findTlv(template, 0x7c), 0x80));
      const revealed = attempt.decrypt(keyBytes, witness);
      const challenge = randomBytes(witness.length);
      const payload = encodeTlv(
        0x7c,
        encodeTlv(0x80, Array.from(revealed)).concat(encodeTlv(0x81, Array.from(challenge))),
      );
      const authResponse = requireSuccess(
        await sendApdu(session, [0x00, 0x87, attempt.alg, 0x9b, payload.length, ...payload, 0x00]),
        `PIV management-key authenticate (${attempt.name})`,
      );
      const encrypted = Uint8Array.from(findTlv(findTlv(authResponse, 0x7c), 0x82));
      if (!sameBytes(encrypted, attempt.encrypt(keyBytes, challenge))) {
        throw new Error('PIV management key was rejected.');
      }
      return;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }
  throw lastError ?? new Error('Could not authenticate the PIV management key.');
}

export async function enrollYubiKeyRsa(options: {
  pivPin: string;
  managementKeyHex?: string;
}): Promise<YubiPublicKey> {
  return withIsoDep(async (session) => {
    await verifyPin(session, options.pivPin);
    await authenticateManagementKey(session, options.managementKeyHex || DEFAULT_MGMT_KEY_HEX);
    const slots = [SLOT_RETIRED_1, 0x83, 0x84, 0x85];
    let lastError: Error | null = null;
    for (const slot of slots) {
      try {
        const generate = [0x00, 0x47, 0x00, slot, 0x05, 0xac, 0x03, 0x80, 0x01, ALG_RSA2048];
        const response = requireSuccess(await sendApdu(session, generate), 'Generate PIV RSA key');
        const parsed = parseGenerateResponse(response);
        parsed.slot = slot;
        return parsed;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
      }
    }
    throw lastError ?? new Error('Could not generate a PIV RSA key on the YubiKey.');
  });
}

export async function yubiDecrypt(options: {
  pivPin: string;
  slot: number;
  ciphertext: Uint8Array;
}): Promise<Uint8Array> {
  if (options.ciphertext.length !== 256) {
    throw new Error('YubiKey RSA-2048 decrypt expects a 256-byte block.');
  }
  return withIsoDep(async (session) => {
    await verifyPin(session, options.pivPin);
    const encoded = encodeTlv(
      0x7c,
      encodeTlv(0x82, []).concat(encodeTlv(0x81, Array.from(options.ciphertext))),
    );
    const extended = [
      0x00,
      0x87,
      ALG_RSA2048,
      options.slot,
      0x00,
      (encoded.length >> 8) & 0xff,
      encoded.length & 0xff,
      ...encoded,
    ];
    let response = await sendApdu(session, extended);
    if (statusWord(response) !== 0x9000) {
      let offset = 0;
      while (offset < encoded.length) {
        const remaining = encoded.length - offset;
        const size = Math.min(255, remaining);
        const cla = remaining > 255 ? 0x10 : 0x00;
        const chunk = encoded.slice(offset, offset + size);
        response = await sendApdu(session, [cla, 0x87, ALG_RSA2048, options.slot, size, ...chunk]);
        offset += size;
      }
    }
    const payload = requireSuccess(response, 'YubiKey RSA decrypt');
    const template = payload[0] === 0x7c ? findTlv(payload, 0x7c) : payload;
    const plaintext = template[0] === 0x82 ? findTlv(template, 0x82) : template;
    return Uint8Array.from(plaintext);
  });
}

export async function scanForPivApplet(): Promise<PivScanResult> {
  if (Platform.OS !== 'android') {
    return {
      status: 'platform-unavailable',
      message: 'NFC key scanning is available in the Android build only.',
    };
  }
  try {
    await withIsoDep(async () => undefined);
    return {
      status: 'piv-found',
      message: 'A PIV applet responded. Hold the same key when unlocking or spending.',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The NFC scan did not complete.';
    if (/native NFC|native module|nfcmanager/i.test(message)) {
      return { status: 'native-build-required', message };
    }
    if (/does not expose/i.test(message)) {
      return { status: 'nfc-unavailable', message };
    }
    if (/Turn on NFC/i.test(message)) {
      return { status: 'nfc-disabled', message };
    }
    if (/No key was read/i.test(message)) {
      return { status: 'scan-timeout', message };
    }
    if (/Select PIV/i.test(message)) {
      return { status: 'piv-not-found', message };
    }
    return { status: 'scan-error', message };
  }
}
