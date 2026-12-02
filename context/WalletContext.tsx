import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { router, useRootNavigation } from 'expo-router';
import {
  deriveWallet,
  fetchWalletBalanceBreakdown,
  fetchWalletTxs,
  listWalletUtxoRows,
  wipeDerived,
  type ChainTx,
  type DerivedWallet,
  type WalletUtxoRow,
} from '@/services/bitcoin';
import {
  APP_NETWORK,
  getPreferredNetwork,
  setPreferredNetwork,
  testMempoolConnection,
  type BitcoinNetwork,
} from '@/services/network';
import { syncAddressDiscovery } from '@/services/vault';
import {
  AUTO_LOCK_OPTIONS,
  DEFAULT_AUTO_LOCK_OPTION_ID,
  UNLOCKED_SESSION_MAX_MS,
  autoLockOptionById,
  getAutoLockOptionId,
  setAutoLockOptionId as persistAutoLockOptionId,
} from '@/services/autoLock';
import { formatChainHttpError } from '@/services/chainErrors';
import {
  DEFAULT_BALANCE_DISPLAY_UNIT,
  getBalanceDisplayUnit,
  setBalanceDisplayUnit as persistBalanceDisplayUnit,
  type BalanceDisplayUnit,
} from '@/services/displayUnit';

import {
  assertSpendPinWithFailureLimit,
  destroyVault,
  getWalletScanBounds,
  loadVault,
  mintSpendPinVerifier,
  vaultWasWipedMessage,
  type VaultRecord,
} from '@/services/vault';

const CHAIN_REFRESH_INTERVAL_MS = 45_000;

type WalletContextValue = {
  ready: boolean;
  vault: VaultRecord | null;
  selectedNetwork: BitcoinNetwork;
  setSelectedNetwork: (network: BitcoinNetwork) => void;
  session: DerivedWallet | null;
  balanceSats: number | null;
  pendingBalanceSats: number | null;
  txs: ChainTx[];
  utxoRows: WalletUtxoRow[];
  utxosLoaded: boolean;
  chainRefreshing: boolean;
  error: string | null;
  chainTipHeight: number | null;
  lastRefreshedAt: number | null;
  balanceDisplayUnit: BalanceDisplayUnit;
  setBalanceDisplayUnit: (unit: BalanceDisplayUnit) => Promise<void>;
  setSession: (wallet: DerivedWallet | null, options?: { appPin?: string }) => void;
  verifySpendPin: (appPin: string) => Promise<void>;
  reloadVaultFromDisk: () => Promise<void>;
  lock: () => void;
  lockToCalculator: () => void;
  autoLockOptionId: string;
  setAutoLockOptionId: (id: string) => Promise<void>;
  enrollmentPin: string | null;
  setEnrollmentPin: (pin: string | null) => void;
  calculatorUnlockPin: string | null;
  setCalculatorUnlockPin: (pin: string | null) => void;
  refresh: (options?: { force?: boolean }) => Promise<void>;
  wipeLocal: () => Promise<void>;
  completeBootSync: () => void;
};

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const rootNavigation = useRootNavigation();
  const [ready, setReady] = useState(false);
  const [vault, setVault] = useState<VaultRecord | null>(null);
  const [selectedNetwork, setSelectedNetworkState] = useState<BitcoinNetwork>('mainnet');
  const [session, setSessionState] = useState<DerivedWallet | null>(null);
  const [balanceSats, setBalanceSats] = useState<number | null>(null);
  const [pendingBalanceSats, setPendingBalanceSats] = useState<number | null>(null);
  const [txs, setTxs] = useState<ChainTx[]>([]);
  const [utxoRows, setUtxoRows] = useState<WalletUtxoRow[]>([]);
  const [utxosLoaded, setUtxosLoaded] = useState(false);
  const [chainRefreshing, setChainRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chainTipHeight, setChainTipHeight] = useState<number | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<number | null>(null);
  const [balanceDisplayUnit, setBalanceDisplayUnitState] = useState<BalanceDisplayUnit>(
    DEFAULT_BALANCE_DISPLAY_UNIT,
  );
  const [enrollmentPin, setEnrollmentPinState] = useState<string | null>(null);
  const [calculatorUnlockPin, setCalculatorUnlockPinState] = useState<string | null>(null);
  const [autoLockOptionId, setAutoLockOptionIdState] = useState(
    () => autoLockOptionById(DEFAULT_AUTO_LOCK_OPTION_ID).id,
  );
  const sessionRef = useRef<DerivedWallet | null>(null);
  const vaultRef = useRef<VaultRecord | null>(null);
  const spendPinVerifierRef = useRef<Uint8Array | null>(null);
  const refreshFlight = useRef<Promise<void> | null>(null);
  const refreshGenRef = useRef(0);
  const lockTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sessionMaxTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sessionUnlockedAtRef = useRef<number | null>(null);
  const returnToCalculator = useRef(false);
  const autoLockDelayMsRef = useRef(autoLockOptionById(DEFAULT_AUTO_LOCK_OPTION_ID).delayMs);
  const bootSyncPendingRef = useRef(false);

  const clearSessionMaxTimer = useCallback(() => {
    if (sessionMaxTimer.current) {
      clearTimeout(sessionMaxTimer.current);
      sessionMaxTimer.current = undefined;
    }
  }, []);

  const lock = useCallback(() => {
    clearSessionMaxTimer();
    sessionUnlockedAtRef.current = null;
    wipeDerived(sessionRef.current);
    sessionRef.current = null;
    spendPinVerifierRef.current = null;
    setSessionState(null);
    setBalanceSats(null);
    setPendingBalanceSats(null);
    setTxs([]);
    setUtxoRows([]);
    setUtxosLoaded(false);
    setChainRefreshing(false);
    setChainTipHeight(null);
    setLastRefreshedAt(null);
    setCalculatorUnlockPinState(null);
    bootSyncPendingRef.current = false;
  }, [clearSessionMaxTimer]);

  const showCalculator = useCallback(() => {
    const go = () => {
      if (typeof router.dismissAll === 'function') {
        try {
          router.dismissAll();
        } catch {
          /* not every stack supports dismissAll */
        }
      }
      const navigation = rootNavigation;
      if (navigation?.isReady()) {
        navigation.dispatch({
          type: 'RESET',
          payload: { index: 0, routes: [{ name: 'index' }] },
        });
        return;
      }
      router.replace('/');
    };
    setTimeout(go, 0);
  }, [rootNavigation]);

  const lockToCalculator = useCallback(() => {
    lock();
    showCalculator();
  }, [lock, showCalculator]);

  const scheduleSessionMaxLock = useCallback(() => {
    clearSessionMaxTimer();
    if (!sessionRef.current) {
      sessionUnlockedAtRef.current = null;
      return;
    }
    const started = sessionUnlockedAtRef.current ?? Date.now();
    sessionUnlockedAtRef.current = started;
    const remaining = UNLOCKED_SESSION_MAX_MS - (Date.now() - started);
    if (remaining <= 0) {
      lockToCalculator();
      return;
    }
    sessionMaxTimer.current = setTimeout(() => {
      sessionMaxTimer.current = undefined;
      if (sessionRef.current) {
        returnToCalculator.current = true;
        lockToCalculator();
      }
    }, remaining);
  }, [clearSessionMaxTimer, lockToCalculator]);

  const setEnrollmentPin = useCallback((pin: string | null) => {
    setEnrollmentPinState(pin);
  }, []);

  const setCalculatorUnlockPin = useCallback((pin: string | null) => {
    setCalculatorUnlockPinState(pin);
  }, []);

  const completeBootSync = useCallback(() => {
    bootSyncPendingRef.current = false;
  }, []);

  const setSession = useCallback((wallet: DerivedWallet | null, options?: { appPin?: string }) => {
    if (wallet !== sessionRef.current) {
      wipeDerived(sessionRef.current);
      const wasEmpty = sessionRef.current == null;
      sessionRef.current = wallet;
      setSessionState(wallet);
      if (wallet && wasEmpty) {
        bootSyncPendingRef.current = true;
        setUtxosLoaded(false);
      }
    }
    if (!wallet) {
      spendPinVerifierRef.current = null;
    } else if (options?.appPin && vaultRef.current) {
      const previous = spendPinVerifierRef.current;
      spendPinVerifierRef.current = mintSpendPinVerifier(options.appPin, vaultRef.current);
      previous?.fill(0);
    }
    setError(null);
    if (wallet) {
      if (options?.appPin) {
        sessionUnlockedAtRef.current = Date.now();
      }
      scheduleSessionMaxLock();
      void setPreferredNetwork(wallet.network).then(() => {
        setSelectedNetworkState(wallet.network);
      });
    } else {
      clearSessionMaxTimer();
      sessionUnlockedAtRef.current = null;
    }
  }, [clearSessionMaxTimer, scheduleSessionMaxLock]);

  const reloadVaultFromDisk = useCallback(async () => {
    const record = await loadVault();
    vaultRef.current = record;
    setVault(record);
  }, []);

  const verifySpendPin = useCallback(
    async (appPin: string) => {
      if (!sessionRef.current) {
        throw new Error('Unlock the wallet before sending.');
      }
      const record = vaultRef.current;
      const verifier = spendPinVerifierRef.current;
      if (!record || !verifier) {
        throw new Error('Unlock the wallet again, then retry send.');
      }
      try {
        await assertSpendPinWithFailureLimit(appPin, record, verifier);
        const fresh = await loadVault();
        if (fresh) vaultRef.current = fresh;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Wrong app PIN.';
        if (vaultWasWipedMessage(message)) {
          await reloadVaultFromDisk();
          lockToCalculator();
        } else {
          await reloadVaultFromDisk();
        }
        throw error instanceof Error ? error : new Error(message);
      }
    },
    [lockToCalculator, reloadVaultFromDisk],
  );

  const setAutoLockOptionId = useCallback(async (id: string) => {
    await persistAutoLockOptionId(id);
    const option = autoLockOptionById(id);
    setAutoLockOptionIdState(option.id);
    autoLockDelayMsRef.current = option.delayMs;
  }, []);

  const setBalanceDisplayUnit = useCallback(async (unit: BalanceDisplayUnit) => {
    await persistBalanceDisplayUnit(unit);
    setBalanceDisplayUnitState(unit);
  }, []);

  const setSelectedNetwork = useCallback(
    (network: BitcoinNetwork) => {
      if (network !== APP_NETWORK) return;
      setSelectedNetworkState(APP_NETWORK);
      void setPreferredNetwork(APP_NETWORK);
    },
    [],
  );

  const refresh = useCallback(async (options?: { force?: boolean }) => {
    const force = options?.force === true;
    if (!force && refreshFlight.current) {
      return refreshFlight.current;
    }
    const gen = ++refreshGenRef.current;
    const stale = () => refreshGenRef.current !== gen;

    const run = (async () => {
      const current = sessionRef.current;
      if (!current) return;
      setChainRefreshing(true);
      try {
        const scanBounds = await getWalletScanBounds(current.network);
        if (stale() || sessionRef.current !== current) return;
        const utxos = await listWalletUtxoRows(current, scanBounds);
        if (stale() || sessionRef.current !== current) return;
        setUtxoRows(utxos);
        setUtxosLoaded(true);
        setError(null);
        const [breakdown, history, tipHeight] = await Promise.all([
          fetchWalletBalanceBreakdown(current, scanBounds),
          fetchWalletTxs(current, scanBounds),
          testMempoolConnection(current.network),
        ]);
        if (stale() || sessionRef.current !== current) return;
        setBalanceSats(breakdown.total);
        setPendingBalanceSats(breakdown.pending);
        setTxs(history);
        setChainTipHeight(tipHeight);
        setLastRefreshedAt(Date.now());
        try {
          const expanded = await syncAddressDiscovery(current);
          if (!expanded || stale() || sessionRef.current !== current) return;
          const nextBounds = await getWalletScanBounds(current.network);
          const [nextUtxos, nextBreakdown, nextHistory, nextTip] = await Promise.all([
            listWalletUtxoRows(current, nextBounds),
            fetchWalletBalanceBreakdown(current, nextBounds),
            fetchWalletTxs(current, nextBounds),
            testMempoolConnection(current.network),
          ]);
          if (stale() || sessionRef.current !== current) return;
          setUtxoRows(nextUtxos);
          setBalanceSats(nextBreakdown.total);
          setPendingBalanceSats(nextBreakdown.pending);
          setTxs(nextHistory);
          setChainTipHeight(nextTip);
          setLastRefreshedAt(Date.now());
        } catch (advanceErr) {
          console.warn('syncAddressDiscovery', advanceErr);
        }
      } catch (err) {
        if (stale()) return;
        setUtxosLoaded(true);
        setError(formatChainHttpError(err));
      } finally {
        if (!stale()) {
          setChainRefreshing(false);
        }
      }
    })();

    refreshFlight.current = run.finally(() => {
      if (refreshGenRef.current === gen) {
        refreshFlight.current = null;
      }
    });
    return refreshFlight.current;
  }, []);

  const wipeLocal = useCallback(async () => {
    if (!sessionRef.current) {
      throw new Error('Unlock the wallet before wiping the local vault.');
    }
    await destroyVault();
    vaultRef.current = null;
    setVault(null);
    lockToCalculator();
  }, [lockToCalculator]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadVault(), getPreferredNetwork(), getAutoLockOptionId(), getBalanceDisplayUnit()])
      .then(([record, preferred, autoLockId, balanceUnit]) => {
        if (cancelled) return;
        setVault(record);
        setSelectedNetworkState(preferred);
        const option = autoLockOptionById(autoLockId);
        setAutoLockOptionIdState(option.id);
        autoLockDelayMsRef.current = option.delayMs;
        setBalanceDisplayUnitState(balanceUnit);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    vaultRef.current = vault;
  }, [vault]);

  useEffect(() => {
    if (!session || bootSyncPendingRef.current) return;
    void refresh({ force: true });
  }, [refresh, session]);

  useEffect(() => {
    if (!session) return;
    const id = setInterval(() => {
      void refresh();
    }, CHAIN_REFRESH_INTERVAL_MS);
    return () => clearInterval(id);
  }, [refresh, session]);

  useEffect(() => {
    const scheduleLock = () => {
      if (lockTimer.current) {
        clearTimeout(lockTimer.current);
        lockTimer.current = undefined;
      }
      if (!sessionRef.current) return;
      const delay = autoLockDelayMsRef.current;
      if (delay < 0) return;
      if (delay === 0) {
        returnToCalculator.current = true;
        lockToCalculator();
        return;
      }
      lockTimer.current = setTimeout(() => {
        lockTimer.current = undefined;
        if (sessionRef.current) {
          returnToCalculator.current = true;
          lockToCalculator();
        }
      }, delay);
    };

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (lockTimer.current) {
          clearTimeout(lockTimer.current);
          lockTimer.current = undefined;
        }
        if (sessionRef.current) {
          scheduleSessionMaxLock();
          void refresh();
          return;
        }
        if (returnToCalculator.current) {
          returnToCalculator.current = false;
          showCalculator();
        }
        return;
      }
      if (state === 'background' && sessionRef.current) {
        scheduleLock();
      }
    });
    return () => {
      sub.remove();
      if (lockTimer.current) clearTimeout(lockTimer.current);
      clearSessionMaxTimer();
    };
  }, [clearSessionMaxTimer, lockToCalculator, refresh, scheduleSessionMaxLock, showCalculator]);

  const value = useMemo(
    () => ({
      ready,
      vault,
      selectedNetwork,
      setSelectedNetwork,
      session,
      balanceSats,
      pendingBalanceSats,
      txs,
      utxoRows,
      utxosLoaded,
      chainRefreshing,
      error,
      chainTipHeight,
      lastRefreshedAt,
      balanceDisplayUnit,
      setBalanceDisplayUnit,
      setSession: (wallet: DerivedWallet | null, options?: { appPin?: string }) => {
        setSession(wallet, options);
        if (wallet) {
          void loadVault().then(setVault);
        }
      },
      verifySpendPin,
      reloadVaultFromDisk,
      lock,
      lockToCalculator,
      autoLockOptionId,
      setAutoLockOptionId,
      enrollmentPin,
      setEnrollmentPin,
      calculatorUnlockPin,
      setCalculatorUnlockPin,
      refresh,
      wipeLocal,
      completeBootSync,
    }),
    [
      ready,
      vault,
      selectedNetwork,
      setSelectedNetwork,
      session,
      balanceSats,
      pendingBalanceSats,
      txs,
      utxoRows,
      utxosLoaded,
      chainRefreshing,
      error,
      chainTipHeight,
      lastRefreshedAt,
      balanceDisplayUnit,
      setBalanceDisplayUnit,
      setSession,
      verifySpendPin,
      reloadVaultFromDisk,
      lock,
      lockToCalculator,
      autoLockOptionId,
      setAutoLockOptionId,
      enrollmentPin,
      setEnrollmentPin,
      calculatorUnlockPin,
      setCalculatorUnlockPin,
      refresh,
      wipeLocal,
      completeBootSync,
    ],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const value = useContext(WalletContext);
  if (!value) {
    throw new Error('useWallet must be used inside WalletProvider.');
  }
  return value;
}

export function rederive(mnemonic: string, network: DerivedWallet['network']): DerivedWallet {
  return deriveWallet(mnemonic, network);
}
