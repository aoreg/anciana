import { Image, Pressable, StyleSheet, Text, type ImageSourcePropType } from 'react-native';

import { colors, fonts, radius } from '@/lib/theme';

import { useType } from './ui';

/** Large icon tile from the "Contact Your Health Support" screen. */
export function ActionTile({
  icon,
  label,
  hint,
  onPress,
}: {
  icon: ImageSourcePropType;
  label: string;
  hint?: string;
  onPress: () => void;
}) {
  const t = useType();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.75 : 1 }]}
    >
      <Image source={icon} style={styles.icon} />
      <Text style={[styles.label, { fontSize: t.small }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    backgroundColor: colors.tile,
    borderRadius: radius,
    minHeight: 90,
    paddingHorizontal: 26,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  icon: { width: 50, height: 50 },
  label: { flex: 1, fontFamily: fonts.black, color: colors.black, textTransform: 'uppercase', letterSpacing: 0.6, textAlign: 'center' },
});
