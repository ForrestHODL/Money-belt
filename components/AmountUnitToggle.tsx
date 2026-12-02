import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';

export type AmountUnit = 'btc' | 'sats';

type Props = {
  value: AmountUnit;
  onChange: (unit: AmountUnit) => void;
  disabled?: boolean;
};

export function AmountUnitToggle({ value, onChange, disabled }: Props) {
  const colors = useColors();

  return (
    <View style={styles.row}>
      {(
        [
          { unit: 'sats' as const, label: 'Sats' },
          { unit: 'btc' as const, label: 'BTC' },
        ] as const
      ).map(({ unit, label }) => {
        const selected = value === unit;
        return (
          <Pressable
            key={unit}
            disabled={disabled}
            onPress={() => onChange(unit)}
            style={[
              styles.chip,
              {
                backgroundColor: selected ? colors.primary : colors.secondary,
                borderColor: colors.border,
                opacity: disabled ? 0.6 : 1,
              },
            ]}
            testID={`amount-unit-${unit}`}
          >
            <Text
              style={{
                color: selected ? colors.primaryForeground : colors.foreground,
                fontWeight: '700',
                fontSize: 13,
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
    paddingVertical: 10,
    alignItems: 'center',
  },
});
