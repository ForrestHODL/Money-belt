import { Buffer } from 'buffer';
import { getRandomBytes } from 'expo-crypto';

const globalRef = globalThis as typeof globalThis & {
  Buffer?: typeof Buffer;
  crypto?: Crypto & { getRandomValues?: (arr: Uint8Array) => Uint8Array };
};

if (!globalRef.Buffer) {
  globalRef.Buffer = Buffer;
}

if (typeof globalRef.crypto?.getRandomValues !== 'function') {
  (globalRef as { crypto: { getRandomValues: (arr: Uint8Array) => Uint8Array } }).crypto = {
    getRandomValues: (arr: Uint8Array) => {
      const bytes = getRandomBytes(arr.length);
      arr.set(bytes);
      return arr;
    },
  };
}
