import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ActionButton, Page, Panel } from '@/components/WalletUI';
import { useWallet } from '@/context/WalletContext';
import { useColors } from '@/hooks/useColors';

export default function CalculatorSettingsScreen() {
  const colors = useColors();
  const router = useRouter();
  const { vault } = useWallet();

  if (vault) {
    return (
      <View style={styles.page}>
        <Page>
          <Panel>
            <Text style={[styles.copy, { color: colors.mutedForeground }]}>
              Settings are not available after your account is created.
            </Text>
            <ActionButton
              title="Back to calculator"
              icon="arrow-left"
              tone="secondary"
              onPress={() => router.back()}
            />
          </Panel>
        </Page>
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <Page>
        <Panel style={styles.panel}>
          <Text style={[styles.title, { color: colors.foreground }]}>Settings</Text>
          <Text style={[styles.copy, { color: colors.mutedForeground }]}>
            On first setup, open MODE to create an account and set your calculator PIN.
          </Text>
          <ActionButton
            title="Create an account"
            icon="user"
            onPress={() => router.push('/create-account' as Href)}
            testID="create-account"
          />
          <ActionButton title="Back" icon="arrow-left" tone="quiet" onPress={() => router.back()} />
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
