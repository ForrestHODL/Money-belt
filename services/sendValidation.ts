import { Address } from '@scure/btc-signer';
import * as btc from '@scure/btc-signer';
import {
  deriveChangeKey,
  DUST_SATS,
  MIN_RELAY_FEE_RATE_SAT_VB,
  planPayment,
  planPaymentFromSelectedUtxos,
  planStonewallPayment,
  type DerivedWallet,
  type PaymentPlan,
  type TaggedUtxo,
  type WalletScanBounds,
} from '@/services/bitcoin';
import { APP_NETWORK, type BitcoinNetwork } from '@/services/network';
import { type PaymentRequest } from '@/services/paymentUri';

export function validatePaymentAddress(address: string, network: BitcoinNetwork = 'mainnet'): string {
  const trimmed = address.trim();
  if (!trimmed) {
    throw new Error('Enter a recipient address.');
  }
  try {
    Address(btc.NETWORK).decode(trimmed);
  } catch {
    throw new Error('That address is not valid mainnet bitcoin (expected bc1…).');
  }
  return trimmed;
}

export function validateSendAmountSats(amountSats: number): void {
  if (!Number.isSafeInteger(amountSats) || amountSats <= 0) {
    throw new Error('Amount must be a positive whole number of satoshis.');
  }
  if (amountSats < DUST_SATS) {
    throw new Error(`Amount is below the dust limit (${DUST_SATS} sats).`);
  }
}

export function validateFeeRate(feeRateSatPerVbyte: number): void {
  if (!Number.isFinite(feeRateSatPerVbyte) || feeRateSatPerVbyte < MIN_RELAY_FEE_RATE_SAT_VB) {
    throw new Error(`Fee rate must be at least ${MIN_RELAY_FEE_RATE_SAT_VB} sat/vB.`);
  }
}

export function validatePaymentPlan(
  plan: PaymentPlan,
  amountSats: number,
  feeRateSatPerVbyte: number,
): void {
  validateFeeRate(feeRateSatPerVbyte);
  if (plan.fee < 1) {
    throw new Error('Network fee is too low for this transaction.');
  }
  if (plan.change > 0 && plan.change < DUST_SATS) {
    throw new Error('Change would be dust; try a slightly different amount or fee.');
  }
  const outTotal =
    amountSats + (plan.stonewall?.decoySats ?? 0) + (plan.change > 0 ? plan.change : 0);
  const inTotal = plan.selected.reduce((sum, u) => sum + u.value, 0);
  if (inTotal < outTotal + plan.fee) {
    throw new Error('Selected inputs cannot cover amount and fee.');
  }
}

/** A normal payment, or a single-wallet Stonewall that looks like a coinjoin. */
export type PaymentOptimization = 'efficiency' | 'stonewall';

export type SendReviewStonewall = {
  decoySats: number;
  decoyAddress: string;
  extraChangeSats: number;
  extraChangeAddress: string | null;
};

export type SendReviewSnapshot = {
  to: string;
  amountSats: number;
  feeSats: number;
  changeSats: number;
  changeAddress: string | null;
  inputCount: number;
  feeRateSatPerVbyte: number;
  plan: PaymentPlan;
  scanBounds: WalletScanBounds;
  enableRbf: boolean;
  optimization: PaymentOptimization;
  stonewall?: SendReviewStonewall;
};

export async function buildSendReviewSnapshot(
  wallet: DerivedWallet,
  options: {
    payment: PaymentRequest;
    amountSats: number;
    feeRateSatPerVbyte: number;
    scanBounds: WalletScanBounds;
    selectedUtxos: TaggedUtxo[];
    peekChangeIndex: number;
    enableRbf?: boolean;
    optimization?: PaymentOptimization;
  },
): Promise<SendReviewSnapshot> {
  const to = validatePaymentAddress(options.payment.address, APP_NETWORK);
  validateSendAmountSats(options.amountSats);
  validateFeeRate(options.feeRateSatPerVbyte);

  const plan =
    options.optimization === 'stonewall'
      ? await planStonewallPayment({
          wallet,
          scanBounds: options.scanBounds,
          amountSats: options.amountSats,
          feeRateSatPerVbyte: options.feeRateSatPerVbyte,
          selected: options.selectedUtxos,
        })
      : options.selectedUtxos.length > 0
        ? await planPaymentFromSelectedUtxos({
            wallet,
            selected: options.selectedUtxos,
            amountSats: options.amountSats,
            feeRateSatPerVbyte: options.feeRateSatPerVbyte,
          })
        : await planPayment({
            wallet,
            scanBounds: options.scanBounds,
            amountSats: options.amountSats,
            feeRateSatPerVbyte: options.feeRateSatPerVbyte,
          });

  validatePaymentPlan(plan, options.amountSats, options.feeRateSatPerVbyte);

  const optimization = options.optimization ?? 'efficiency';
  const stonewall = plan.stonewall
    ? {
        decoySats: plan.stonewall.decoySats,
        decoyAddress: deriveChangeKey(wallet, options.peekChangeIndex).address,
        extraChangeSats: plan.stonewall.extraChangeSats,
        extraChangeAddress:
          plan.stonewall.extraChangeSats > 0
            ? deriveChangeKey(wallet, options.peekChangeIndex + 1).address
            : null,
      }
    : undefined;
  const changeAddress = stonewall
    ? stonewall.extraChangeAddress
    : plan.change > 0
      ? deriveChangeKey(wallet, options.peekChangeIndex).address
      : null;

  return {
    to,
    amountSats: options.amountSats,
    feeSats: plan.fee,
    changeSats: plan.change,
    changeAddress,
    inputCount: plan.selected.length,
    feeRateSatPerVbyte: options.feeRateSatPerVbyte,
    plan,
    scanBounds: options.scanBounds,
    enableRbf: options.enableRbf !== false,
    optimization,
    stonewall,
  };
}