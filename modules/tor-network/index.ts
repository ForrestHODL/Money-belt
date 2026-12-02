import { Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';

export type TorStatus = {
  bootstrap: string;
  running: boolean;
};

type NativeTorModule = {
  getStatus(): TorStatus;
  ensureRunning(): Promise<TorStatus>;
  stop(): Promise<TorStatus>;
  fetch(
    url: string,
    method: string,
    headers: Record<string, string>,
    body: string | null,
    timeoutSeconds: number,
  ): Promise<{ status: number; body: string; headers: Record<string, string> }>;
  fetchDirect(
    url: string,
    method: string,
    headers: Record<string, string>,
    body: string | null,
    timeoutSeconds: number,
  ): Promise<{ status: number; body: string; headers: Record<string, string> }>;
};

function native(): NativeTorModule {
  if (Platform.OS !== 'android') {
    throw new Error('Built-in Tor is only available on the Android build.');
  }
  return requireNativeModule<NativeTorModule>('TorNetwork');
}

function requestInitToNativeArgs(init: RequestInit = {}) {
  const headers: Record<string, string> = {};
  if (init.headers) {
    if (init.headers instanceof Headers) {
      init.headers.forEach((value, key) => {
        headers[key] = value;
      });
    } else if (Array.isArray(init.headers)) {
      for (const [key, value] of init.headers) {
        headers[key] = value;
      }
    } else {
      Object.assign(headers, init.headers);
    }
  }
  const method = (init.method ?? 'GET').toUpperCase();
  const body =
    init.body == null
      ? null
      : typeof init.body === 'string'
        ? init.body
        : String(init.body);
  return { method, headers, body };
}

function nativeResultToResponse(result: {
  status: number;
  body: string;
  headers: Record<string, string>;
}): Response {
  const responseHeaders = new Headers();
  for (const [key, value] of Object.entries(result.headers)) {
    responseHeaders.set(key, value);
  }
  return new Response(result.body, { status: result.status, headers: responseHeaders });
}

export function getTorStatus(): TorStatus {
  return native().getStatus();
}

export function ensureTorRunning(): Promise<TorStatus> {
  return native().ensureRunning();
}

export function stopTor(): Promise<TorStatus> {
  return native().stop();
}

export async function torHttpFetch(
  url: string,
  init: RequestInit = {},
  timeoutSeconds = 90,
): Promise<Response> {
  const { method, headers, body } = requestInitToNativeArgs(init);
  const result = await native().fetch(url, method, headers, body, timeoutSeconds);
  return nativeResultToResponse(result);
}

export async function clearnetHttpFetch(
  url: string,
  init: RequestInit = {},
  timeoutSeconds = 60,
): Promise<Response> {
  const { method, headers, body } = requestInitToNativeArgs(init);
  const result = await native().fetchDirect(url, method, headers, body, timeoutSeconds);
  return nativeResultToResponse(result);
}
