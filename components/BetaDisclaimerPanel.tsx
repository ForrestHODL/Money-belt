import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Panel } from '@/components/WalletUI';
import { APP_VERSION, BETA_DISCLOSURE_SHORT } from '@/constants/buildInfo';
import { useColors } from '@/hooks/useColors';

export function BetaDisclaimerPanel() {
  const colors = useColors();

  return (
    <Panel style={styles.panel}>
      <Text style={[styles.title, { color: colors.destructive }]}>Beta  -  use at your own risk</Text>
      <Text style={[styles.version, { color: colors.mutedForeground }]}>Money Belt v{APP_VERSION} (pre-release)</Text>
      <Text style={[styles.copy, { color: colors.mutedForeground }]}>{BETA_DISCLOSURE_SHORT}</Text>
      <View style={[styles.chip, { borderColor: colors.border, backgroundColor: colors.secondary }]}>
        <Text style={[styles.chipText, { color: colors.foreground }]}>AI-assisted codebase · not audited</Text>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 8, marginBottom: 4 },
  title: { fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
  version: { fontSize: 12, fontWeight: '600' },
  copy: { fontSize: 13, lineHeight: 19 },
  chip: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 2,
  },
  chipText: { fontSize: 11, fontWeight: '700' },
});