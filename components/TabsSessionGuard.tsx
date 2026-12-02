import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useWallet } from '@/context/WalletContext';

/** Wallet tabs require an unlocked session; otherwise return to the calculator disguise. */
export function TabsSessionGuard() {
  const { ready, session } = useWallet();
  const router = useRouter();

  useEffect(() => {
    if (!ready || session) return;
    router.replace('/');
  }, [ready, router, session]);

  return null;
}