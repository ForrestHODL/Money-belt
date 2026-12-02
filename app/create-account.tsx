import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ActionButton, Field, Page, Panel } from '@/components/WalletUI';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

export default function CreateAccountScreen() {
  const colors = useColors();
  const router = useRouter();
  const { vault, setEnrollmentPin } = useWallet();
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');

  if (vault) {
    router.replace('/');
    return null;
  }

  const ready = pin.length === 6 && pin === confirm;

  return (
    <View style={styles.page}>
      <Page>
        <Panel style={styles.panel}>
          <Text style={[styles.title, { color: colors.foreground }]}>Create an account</Text>
          <Text style={[styles.copy, { color: colors.mutedForeground }]}>
            Choose a 6-digit PIN. You will enter this PIN on the calculator keypad to open your wallet.
          </Text>
          <Field
            label="6-digit PIN"
            value={pin}
            onChangeText={(value) => setPin(digitsOnly(value))}
            keyboardType="number-pad"
            secure
            testID="create-pin"
          />
          <Field
            label="Confirm PIN"
            value={confirm}
            onChangeText={(value) => setConfirm(digitsOnly(value))}
            keyboardType="number-pad"
            secure
            testID="create-pin-confirm"
          />
          <ActionButton
            title="Continue"
            icon="arrow-right"
            disabled={!ready}
            onPress={() => {
              setEnrollmentPin(pin);
              router.replace('/setup');
            }}
            testID="create-account-continue"
          />
          <ActionButton title="Cancel" icon="arrow-left" tone="quiet" onPress={() => router.back()} />
        </Panel>
      </Page>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#1b1b1f' },
  panel: { gap: 12 },
  title: { fontSize: 22, fontWeight: '700' },
  copy: { fontSize: 13, lineHeight: 20 },
});
