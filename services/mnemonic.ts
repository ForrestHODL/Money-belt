import { sha256 } from '@noble/hashes/sha256';
import { entropyToMnemonic, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';

const WORD_SET = new Set(wordlist);

export function normalizeWords(input: string): string[] {
  return input
    .trim()
    .toLowerCase()
    .replace(/[“”‘’']/g, '')
    .split(/[\s,;|/]+/)
    .map((word) => word.trim())
    .map((word) => word.replace(/^\d+[\.)\:-]+/, ''))
    .map((word) => word.replace(/[^a-z]/g, ''))
    .filter((word) => word.length > 0 && !/^\d+$/.test(word));
}

export function isBip39Word(word: string): boolean {
  return WORD_SET.has(word.toLowerCase());
}

export function unknownWords(words: string[]): string[] {
  return words.filter((word) => !isBip39Word(word));
}

function bitsFromWords(words: string[]): string {
  return words
    .map((word) => {
      const index = wordlist.indexOf(word);
      if (index < 0) {
        throw new Error(`Not in the BIP39 list: ${word}`);
      }
      return index.toString(2).padStart(11, '0');
    })
    .join('');
}

function bitsToBytes(bits: string): Uint8Array {
  if (bits.length % 8 !== 0) {
    throw new Error('Entropy bit length must be a multiple of 8.');
  }
  const bytes = new Uint8Array(bits.length / 8);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  }
  return bytes;
}

function prefixToInt(prefix: string[]): bigint {
  let value = 0n;
  for (const word of prefix) {
    const index = wordlist.indexOf(word);
    if (index < 0) {
      throw new Error(`Not in the BIP39 list: ${word}`);
    }
    value = (value << 11n) | BigInt(index);
  }
  return value;
}

function intToBytes(value: bigint, bitLength: number): Uint8Array {
  const bytes = new Uint8Array(bitLength / 8);
  let remaining = value;
  for (let i = bytes.length - 1; i >= 0; i -= 1) {
    bytes[i] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  return bytes;
}

export function validFinalWords(prefix: string[]): string[] {
  if (prefix.length !== 11 && prefix.length !== 23) {
    throw new Error('Checksum completion needs 11 words (12-word seed) or 23 words (24-word seed).');
  }
  const unknown = unknownWords(prefix);
  if (unknown.length > 0) {
    throw new Error(`Not in the BIP39 list: ${unknown.join(', ')}`);
  }
  const leftoverEntropyBits = prefix.length === 11 ? 7 : 3;
  const checksumBits = prefix.length === 11 ? 4 : 8;
  const entropyBits = leftoverEntropyBits + prefix.length * 11;
  const prefixBits = prefixToInt(prefix);
  const valid: string[] = [];
  for (let extra = 0; extra < 1 << leftoverEntropyBits; extra += 1) {
    const entropy = (prefixBits << BigInt(leftoverEntropyBits)) | BigInt(extra);
    const digest = sha256(intToBytes(entropy, entropyBits));
    const checksum = checksumBits === 4 ? digest[0] >> 4 : digest[0];
    valid.push(wordlist[(extra << checksumBits) | checksum]);
  }
  return valid;
}

export function validTwentyFourthWords(words23: string[]): string[] {
  if (words23.length !== 23) {
    throw new Error('Checksum completion needs exactly 23 words.');
  }
  return validFinalWords(words23);
}

export function validTwelfthWords(words11: string[]): string[] {
  if (words11.length !== 11) {
    throw new Error('Checksum completion needs exactly 11 words.');
  }
  return validFinalWords(words11);
}

/** Completes the last word by setting leftover entropy bits to 0, then applying the BIP39 checksum. */
export function completeChecksumWord(prefix: string[]): string {
  const unknown = unknownWords(prefix);
  if (unknown.length > 0) {
    throw new Error(`Not in the BIP39 list: ${unknown.join(', ')}`);
  }
  let entropyBits: string;
  if (prefix.length === 11) {
    entropyBits = `${bitsFromWords(prefix)}0000000`;
  } else if (prefix.length === 23) {
    entropyBits = `${bitsFromWords(prefix)}000`;
  } else {
    throw new Error('Auto checksum needs 11 words or 23 words.');
  }
  const mnemonic = entropyToMnemonic(bitsToBytes(entropyBits), wordlist);
  const last = mnemonic.split(' ').at(-1);
  if (!last) {
    throw new Error('Could not compute the checksum word.');
  }
  return last;
}

function completeWithChecksum(prefix: string[], checksumWord?: string): string {
  if (!checksumWord) {
    throw new Error('Pick the checksum word, or tap Fill checksum.');
  }
  if (!isBip39Word(checksumWord)) {
    throw new Error(`Not in the BIP39 list: ${checksumWord}`);
  }
  const phrase = `${prefix.join(' ')} ${checksumWord}`;
  if (!validateMnemonic(phrase, wordlist)) {
    throw new Error('That checksum word is not valid for this prefix.');
  }
  return phrase;
}

export function parseImportPhrase(input: string, checksumWord?: string): string {
  const words = normalizeWords(input);
  const unknown = unknownWords(words);
  if (unknown.length > 0) {
    throw new Error(`Not in the BIP39 list: ${unknown.join(', ')}`);
  }
  if (words.length === 24 || words.length === 12) {
    const phrase = words.join(' ');
    if (!validateMnemonic(phrase, wordlist)) {
      throw new Error(
        `That ${words.length}-word phrase fails the BIP39 checksum. Check the last word, or use 11/23 words and Fill checksum.`,
      );
    }
    return phrase;
  }
  if (words.length === 23 || words.length === 11) {
    return completeWithChecksum(words, checksumWord);
  }
  throw new Error(
    'Enter a 12-word or 24-word BIP39 phrase. 11 or 23 words are allowed if you fill the checksum word.',
  );
}
