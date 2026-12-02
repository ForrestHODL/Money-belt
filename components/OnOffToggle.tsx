import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';

type Props = {
  value: boolean;
  onChange: (enabled: boolean) => void;
  disabled?: boolean;
};

export function OnOffToggle({ value, onChange, disabled }: Props) {
  const colors = useColors();

  return (
    <View style={styles.row}>
      {(
        [
          { enabled: true, label: 'On' },
          { enabled: false, label: 'Off' },
        ] as const
      ).map(({ enabled, label }) => {
        const selected = value === enabled;
        return (
          <Pressable
            key={label}
            disabled={disabled}
            onPress={() => onChange(enabled)}
            style={[
              styles.chip,
              {
                backgroundColor: selected ? colors.primary : colors.secondary,
                borderColor: colors.border,
                opacity: disabled ? 0.6 : 1,
              },
            ]}
            testID={`tor-${label.toLowerCase()}`}
          >
            <Text
              style={{
                color: selected ? colors.primaryForeground : colors.foreground,
                fontWeight: '700',
                fontSize: 14,
              }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  chip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
});
