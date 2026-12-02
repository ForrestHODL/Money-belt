import { Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';

export type StrongBoxStatus = {
  moduleLoaded?: boolean;
  strongBoxFeature: boolean;
  hasKey: boolean;
  insideSecureHardware: boolean;
  strongBoxKey: boolean;
  securityLevelName?: string;
  probePassed?: boolean;
  error?: string;
};

type NativeModule = {
  getStatus(): StrongBoxStatus;
  createKey(): Promise<StrongBoxStatus>;
  encrypt(plaintextB64: string): Promise<string>;
  decrypt(payloadB64: string): Promise<string>;
  deleteKey(): Promise<void>;
};

function native(): NativeModule {
  if (Platform.OS !== 'android') {
    throw new Error('StrongBox storage is only available on the Android build.');
  }
  return requireNativeModule<NativeModule>('StrongboxVault');
}

export function getStrongBoxStatus(): StrongBoxStatus {
  return native().getStatus();
}

export function createStrongBoxKey(): Promise<StrongBoxStatus> {
  return native().createKey();
}

export function strongBoxEncrypt(plaintextB64: string): Promise<string> {
  return native().encrypt(plaintextB64);
}

export function strongBoxDecrypt(payloadB64: string): Promise<string> {
  return native().decrypt(payloadB64);
}

export function deleteStrongBoxKey(): Promise<void> {
  return native().deleteKey();
}
