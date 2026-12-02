import React, { type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';

type IconName = ComponentProps<typeof Feather>['name'];

type Props = {
  title: string;
  subtitle?: string;
  icon: IconName;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
};

export function SettingsExpandableSection({
  title,
  subtitle,
  icon,
  expanded,
  onToggle,
  children,
}: Props) {
  const colors = useColors();

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderRadius: colors.radius,
        },
      ]}
    >
      <Pressable
        onPress={onToggle}
        style={({ pressed }) => [styles.header, pressed && { opacity: 0.85 }]}
        testID={`settings-section-${title}`}
      >
        <View style={[styles.iconBox, { backgroundColor: colors.accent }]}>
          <Feather name={icon} size={17} color={colors.primary} />
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: colors.foreground }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>{subtitle}</Text>
          ) : null}
        </View>
        <Feather
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.mutedForeground}
        />
      </Pressable>
      {expanded ? <View style={[styles.body, { borderTopColor: colors.border }]}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderWidth: 1, overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: '700' },
  subtitle: { fontSize: 12, lineHeight: 17 },
  body: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 12,
  },
});
