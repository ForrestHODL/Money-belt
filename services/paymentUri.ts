export type PaymentRequest = {
  address: string;
  amountBtc?: string;
  /** BIP78 payjoin endpoint from the `pj=` query parameter. */
  payjoinEndpoint?: string;
  /** `pjos=1` allows the receiver to substitute the payment output address. */
  payjoinOutputSubstitution?: boolean;
  /** Raw BIP21 string when the request came from a full URI (scan or paste). */
  bip21?: string;
};

/** Default max additional fee the sender may contribute from change (BIP78), in sats. */
export const PAYJOIN_MAX_ADDITIONAL_FEE_CONTRIBUTION_SATS = 50_000;

export function toPaymentUri(address: string, amountBtc?: string): string {
  const trimmed = address.trim();
  if (!amountBtc) return `bitcoin:${trimmed}`;
  return `bitcoin:${trimmed}?amount=${encodeURIComponent(amountBtc)}`;
}

export function hasPayjoinEndpoint(request: PaymentRequest): boolean {
  return Boolean(request.payjoinEndpoint?.trim());
}

function readQueryParam(params: URLSearchParams, key: string): string | undefined {
  const value = params.get(key);
  if (value == null || value === '') return undefined;
  return value;
}

export function parsePaymentRequest(input: string): PaymentRequest {
  const raw = input.trim();
  if (!raw) {
    throw new Error('The QR code was empty.');
  }
  if (!/^bitcoin:/i.test(raw)) {
    return { address: raw };
  }
  const withoutScheme = raw.replace(/^bitcoin:/i, '').replace(/^\/\//, '');
  const [addressPart, query] = withoutScheme.split('?');
  const address = decodeURIComponent(addressPart).trim();
  if (!address) {
    throw new Error('That QR code has no bitcoin address.');
  }
  let amountBtc: string | undefined;
  let payjoinEndpoint: string | undefined;
  let payjoinOutputSubstitution: boolean | undefined;
  if (query) {
    const params = new URLSearchParams(query);
    amountBtc = readQueryParam(params, 'amount');
    payjoinEndpoint = readQueryParam(params, 'pj');
    const pjos = readQueryParam(params, 'pjos');
    if (pjos === '1' || pjos?.toLowerCase() === 'true') {
      payjoinOutputSubstitution = true;
    } else if (pjos === '0' || pjos?.toLowerCase() === 'false') {
      payjoinOutputSubstitution = false;
    }
  }
  return {
    address,
    amountBtc,
    payjoinEndpoint,
    payjoinOutputSubstitution,
    bip21: raw,
  };
}

export function resolveRecipientInput(input: string): PaymentRequest {
  const trimmed = input.trim();
  if (/^bitcoin:/i.test(trimmed)) {
    return parsePaymentRequest(trimmed);
  }
  return { address: trimmed };
}
