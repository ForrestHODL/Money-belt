import React, { type ComponentProps, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { networkChipLabel, type BitcoinNetwork } from '@/services/network';
import colors from '@/constants/colors';

type IconName = ComponentProps<typeof Feather>['name'];

type Palette = (typeof colors)['light'] & { radius: number };

/** Subtle lift on cards (Sparrow site screenshot style). */
function panelShadow(palette: Palette) {
  const isDark = palette.background === colors.dark.background;
  if (isDark) {
    return {
      shadowColor: '#000000',
      shadowOpacity: 0.22,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    };
  }
  return {
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  };
}

export function Page({ children }: { children: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.pageContent,
          {
            paddingTop:
              Platform.OS === 'web' ? 67 : Math.max(insets.top, 14),
            paddingBottom: Platform.OS === 'web' ? 36 : 28,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function Wordmark({
  subtitle,
  network = 'testnet',
}: {
  subtitle: string;
  network?: BitcoinNetwork;
}) {
  const colors = useColors();
  return (
    <View style={styles.wordmark}>
      <View
        style={[
          styles.brandMark,
          { backgroundColor: colors.primary, borderRadius: colors.radius },
        ]}
      >
        <Feather name="shield" size={17} color={colors.primaryForeground} />
      </View>
      <View style={styles.flexOne}>
        <Text style={[styles.wordmarkName, { color: colors.foreground }]}>
          Graphing Calculator
        </Text>
        <Text style={[styles.wordmarkSub, { color: colors.mutedForeground }]}>
          {subtitle}
        </Text>
      </View>
      <View
        style={[
          styles.networkChip,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={[styles.statusDot, { backgroundColor: colors.primary }]} />
        <Text style={[styles.networkText, { color: colors.foreground }]}>
          {networkChipLabel(network)}
        </Text>
      </View>
    </View>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <Text style={[styles.eyebrow, { color: colors.mutedForeground }]}>
      {children}
    </Text>
  );
}

export function Panel({
  children,
  style,
}: {
  children: ReactNode;
  style?: object;
}) {
  const colors = useColors();
  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderRadius: colors.radius,
          ...panelShadow(colors),
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function ActionButton({
  title,
  onPress,
  icon,
  tone = 'primary',
  disabled = false,
  testID,
}: {
  title: string;
  onPress: () => void;
  icon?: IconName;
  tone?: 'primary' | 'secondary' | 'quiet';
  disabled?: boolean;
  testID?: string;
}) {
  const colors = useColors();
  const backgroundColor =
    tone === 'primary'
      ? colors.primary
      : tone === 'secondary'
        ? colors.secondary
        : 'transparent';
  const foregroundColor =
    tone === 'primary' ? colors.primaryForeground : colors.foreground;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.actionButton,
        {
          backgroundColor,
          borderColor: tone === 'quiet' ? 'transparent' : colors.border,
          borderRadius: colors.radius,
          opacity: disabled ? 0.48 : pressed ? 0.82 : 1,
        },
      ]}
    >
      <Text style={[styles.actionText, { color: foregroundColor }]}>
        {title}
      </Text>
      {icon ? <Feather name={icon} size={17} color={foregroundColor} /> : null}
    </Pressable>
  );
}

export function SecurityRow({
  icon,
  title,
  detail,
  state,
}: {
  icon: IconName;
  title: string;
  detail: string;
  state: string;
}) {
  const colors = useColors();
  return (
    <View style={[styles.securityRow, { borderBottomColor: colors.border }]}>
      <View style={[styles.rowIcon, { backgroundColor: colors.secondary }]}>
        <Feather name={icon} size={17} color={colors.foreground} />
      </View>
      <View style={styles.flexOne}>
        <Text style={[styles.rowTitle, { color: colors.foreground }]}>
          {title}
        </Text>
        <Text style={[styles.rowDetail, { color: colors.mutedForeground }]}>
          {detail}
        </Text>
      </View>
      <Text style={[styles.rowState, { color: colors.mutedForeground }]}>
        {state}
      </Text>
    </View>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secure,
  keyboardType,
  multiline,
  autoCapitalize = 'none',
  testID,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secure?: boolean;
  keyboardType?: 'default' | 'number-pad' | 'decimal-pad' | 'numeric';
  multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences';
  testID?: string;
}) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      {label.trim() ? (
        <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
      ) : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        secureTextEntry={secure}
        keyboardType={keyboardType}
        multiline={multiline}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        textContentType="none"
        testID={testID}
        style={[
          styles.fieldInput,
          {
            color: colors.foreground,
            borderColor: colors.border,
            backgroundColor: colors.card,
            borderRadius: colors.radius,
            minHeight: multiline ? 120 : 52,
            textAlignVertical: multiline ? 'top' : 'center',
          },
        ]}
      />
    </View>
  );
}

export function BackHeader({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  const colors = useColors();
  return (
    <View style={styles.backHeader}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={onBack}
        hitSlop={12}
        testID="back-button"
      >
        <Feather name="arrow-left" size={22} color={colors.foreground} />
      </Pressable>
      <Text style={[styles.backTitle, { color: colors.foreground }]}>
        {title}
      </Text>
      <View style={styles.backSpacer} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  pageContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    gap: 20,
  },
  flexOne: { flex: 1 },
  wordmark: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  brandMark: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmarkName: {
    fontSize: 15,
    letterSpacing: 0.2,
    fontWeight: '700',
  },
  wordmarkSub: {
    fontSize: 12,
    marginTop: 3,
  },
  networkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusDot: { width: 6, height: 6, borderRadius: 4 },
  networkText: { fontSize: 9, letterSpacing: 1, fontWeight: '700' },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 0.8,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  panel: {
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  actionButton: {
    minHeight: 48,
    borderWidth: 1,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  actionText: { fontSize: 14, fontWeight: '700' },
  securityRow: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 13, fontWeight: '600' },
  rowDetail: { fontSize: 11, lineHeight: 16, marginTop: 4 },
  rowState: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'right',
    maxWidth: 72,
  },
  backHeader: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backTitle: { fontSize: 16, fontWeight: '700' },
  backSpacer: { width: 22 },
  field: { gap: 8 },
  fieldLabel: {
    fontSize: 10,
    letterSpacing: 1.4,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  fieldInput: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
});
