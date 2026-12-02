import { gcm } from '@noble/ciphers/aes';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { randomBytes } from '@noble/hashes/utils';
import forge from 'node-forge';
import {
  b64ToBytes,
  binaryStringToBytes,
  bytesToB64,
  bytesToBinaryString,
  concatBytes,
} from '@/services/bytes';

const PIN_ITERATIONS = 210_000;
const GCM_NONCE_LENGTH = 12;

export function randomKey32(): Uint8Array {
  return randomBytes(32);
}

export function randomSalt(): Uint8Array {
  return randomBytes(16);
}

export function derivePinKey(pin: string, salt: Uint8Array): Uint8Array {
  return pbkdf2(sha256, pin, salt, { c: PIN_ITERATIONS, dkLen: 32 });
}

export function aesGcmEncrypt(key: Uint8Array, plaintext: Uint8Array): Uint8Array {
  const nonce = randomBytes(GCM_NONCE_LENGTH);
  const ciphertext = gcm(key, nonce).encrypt(plaintext);
  return concatBytes(nonce, ciphertext);
}

export function aesGcmDecrypt(key: Uint8Array, payload: Uint8Array): Uint8Array {
  if (payload.length <= GCM_NONCE_LENGTH) {
    throw new Error('Ciphertext is too short.');
  }
  const nonce = payload.slice(0, GCM_NONCE_LENGTH);
  const ciphertext = payload.slice(GCM_NONCE_LENGTH);
  return gcm(key, nonce).decrypt(ciphertext);
}

export function rsaPkcs1Encrypt(
  modulusHex: string,
  exponentHex: string,
  plaintext: Uint8Array,
): Uint8Array {
  const publicKey = forge.pki.rsa.setPublicKey(
    new forge.jsbn.BigInteger(modulusHex, 16),
    new forge.jsbn.BigInteger(exponentHex, 16),
  );
  const encrypted = publicKey.encrypt(bytesToBinaryString(plaintext), 'RSAES-PKCS1-V1_5');
  return binaryStringToBytes(encrypted);
}

export function stripPkcs1Type2(block: Uint8Array): Uint8Array {
  if (block.length >= 11 && block[0] === 0x00 && block[1] === 0x02) {
    let separator = 2;
    while (separator < block.length && block[separator] !== 0x00) {
      separator += 1;
    }
    if (separator >= block.length - 1) {
      throw new Error('YubiKey RSA padding was malformed.');
    }
    return block.slice(separator + 1);
  }
  return block;
}

export function utf8ToBytes(value: string): Uint8Array {
  return new Uint8Array(new TextEncoder().encode(value));
}

export function bytesToUtf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

export function packedToB64(bytes: Uint8Array): string {
  return bytesToB64(bytes);
}

export function b64ToPacked(value: string): Uint8Array {
  return b64ToBytes(value);
}

function ecbBlock(
  algorithm: 'AES-ECB' | '3DES-ECB',
  key: Uint8Array,
  block: Uint8Array,
  decrypt: boolean,
): Uint8Array {
  const cipher = decrypt
    ? forge.cipher.createDecipher(algorithm, bytesToBinaryString(key))
    : forge.cipher.createCipher(algorithm, bytesToBinaryString(key));
  cipher.start();
  cipher.update(forge.util.createBuffer(bytesToBinaryString(block)));
  // PIV management-key blocks are exact cipher blocks. PKCS#7 would add another block.
  const mode = cipher.mode as forge.cipher.Mode & { pad?: false; unpad?: false };
  mode.pad = false;
  mode.unpad = false;
  if (!cipher.finish()) {
    throw new Error('Could not process the PIV management-key block.');
  }
  return binaryStringToBytes(cipher.output.getBytes());
}

export function tripleDesEcbEncrypt(key: Uint8Array, block: Uint8Array): Uint8Array {
  return ecbBlock('3DES-ECB', key, block, false);
}

export function tripleDesEcbDecrypt(key: Uint8Array, block: Uint8Array): Uint8Array {
  return ecbBlock('3DES-ECB', key, block, true);
}

export function aesEcbEncrypt(key: Uint8Array, block: Uint8Array): Uint8Array {
  return ecbBlock('AES-ECB', key, block, false);
}

export function aesEcbDecrypt(key: Uint8Array, block: Uint8Array): Uint8Array {
  return ecbBlock('AES-ECB', key, block, true);
}
