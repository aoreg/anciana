import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { MIN_TOUCH, colors, radius, type as typeScale } from '@/lib/theme';

export function useType() {
  const { textScale } = useAuth();
  return typeScale(textScale);
}

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const body = <View style={styles.inner}>{children}</View>;
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {scroll ? <ScrollView contentContainerStyle={styles.scroll}>{body}</ScrollView> : body}
    </SafeAreaView>
  );
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useType();
  return (
    <Text accessibilityRole="header" style={[{ fontSize: t.title, fontWeight: '700', color: colors.ink }, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, style, soft }: { children: ReactNode; style?: StyleProp<TextStyle>; soft?: boolean }) {
  const t = useType();
  return (
    <Text style={[{ fontSize: t.body, lineHeight: t.body * 1.4, color: soft ? colors.inkSoft : colors.ink }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'quiet';

export function BigButton({
  label,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  icon,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  loading?: boolean;
  icon?: string;
  accessibilityHint?: string;
}) {
  const t = useType();
  const bg = { primary: colors.primary, secondary: colors.surface, danger: colors.danger, quiet: 'transparent' }[kind];
  const fg = kind === 'primary' || kind === 'danger' ? colors.primaryInk : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        kind === 'secondary' && styles.buttonOutline,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={{ color: fg, fontSize: t.body, fontWeight: '700', textAlign: 'center' }}>
          {icon ? `${icon}  ` : ''}
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useType();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.chip, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={{ fontSize: t.small, color: colors.ink }}>{label}</Text>
    </Pressable>
  );
}

export function Stat({ value, label }: { value: string; label: string }) {
  const t = useType();
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={{ fontSize: t.hero, fontWeight: '800', color: colors.primary }}>{value}</Text>
      <Text style={{ fontSize: t.small, color: colors.inkSoft, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  const t = useType();
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: t.small, marginTop: 8 }}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  inner: { flex: 1, padding: 22, gap: 18, width: '100%', maxWidth: 720, alignSelf: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  button: {
    minHeight: MIN_TOUCH,
    borderRadius: radius,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonOutline: { borderWidth: 2, borderColor: colors.primary },
  chip: {
    backgroundColor: colors.chip,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 48,
    justifyContent: 'center',
  },
  stat: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 8 },
});
