import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TabBar } from './TabBar';

import { useAuth } from '@/lib/auth';
import { MIN_TOUCH, colors, fonts, radius, type as typeScale } from '@/lib/theme';

export function useType() {
  const { textScale } = useAuth();
  return typeScale(textScale);
}

export function Screen({
  children,
  scroll = true,
  tabs = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** Show the Today / Metrics / You bar at the bottom. */
  tabs?: boolean;
}) {
  const body = <View style={styles.inner}>{children}</View>;
  return (
    <SafeAreaView style={styles.screen} edges={tabs ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}>
      {scroll ? <ScrollView contentContainerStyle={styles.scroll}>{body}</ScrollView> : body}
      {tabs && <TabBar />}
    </SafeAreaView>
  );
}

/** The back arrow in the top-left corner of inner screens. */
export function BackButton({ onPress, label = 'Back' }: { onPress?: () => void; label?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={16}
      onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace('/home')))}
      style={({ pressed }) => [styles.back, { opacity: pressed ? 0.5 : 1 }]}
    >
      <Image source={require('../../assets/design/back.png')} style={{ width: 24, height: 24 }} />
    </Pressable>
  );
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useType();
  return (
    <Text accessibilityRole="header" style={[{ fontSize: t.title, fontFamily: fonts.black, color: colors.ink }, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, style, soft }: { children: ReactNode; style?: StyleProp<TextStyle>; soft?: boolean }) {
  const t = useType();
  return (
    <Text
      style={[
        { fontSize: t.body, lineHeight: t.body * 1.4, fontFamily: fonts.regular, color: soft ? colors.inkSoft : colors.ink },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

type ButtonKind = 'primary' | 'action' | 'secondary' | 'danger' | 'quiet';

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
  const bg = {
    primary: colors.primary,
    action: colors.action,
    secondary: colors.surface,
    danger: colors.danger,
    quiet: 'transparent',
  }[kind];
  const fg = kind === 'secondary' || kind === 'quiet' ? colors.primary : colors.primaryInk;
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
        <Text
          style={{
            color: fg,
            fontSize: kind === 'quiet' ? t.small : t.small,
            fontFamily: fonts.black,
            textAlign: 'center',
            letterSpacing: kind === 'quiet' ? 0 : 0.6,
            textTransform: kind === 'quiet' ? 'none' : 'uppercase',
          }}
        >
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
      <Text style={{ fontSize: t.small, fontFamily: fonts.medium, color: colors.ink }}>{label}</Text>
    </Pressable>
  );
}

export function Stat({ value, label }: { value: string; label: string }) {
  const t = useType();
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={{ fontSize: t.hero, fontFamily: fonts.black, color: colors.primary }}>{value}</Text>
      <Text style={{ fontSize: t.small, fontFamily: fonts.regular, color: colors.inkSoft, textAlign: 'center' }}>
        {label}
      </Text>
    </View>
  );
}

/** The Anciana wordmark, set in the brand serif. */
export function Wordmark({ size = 35 }: { size?: number }) {
  return (
    <Text accessibilityRole="header" style={{ fontFamily: fonts.brand, fontSize: size, color: colors.ink }}>
      Anciana
    </Text>
  );
}

/** Rounded section header bar ("Session In Progress", card titles). */
export function Pill({ label, style }: { label: string; style?: StyleProp<ViewStyle> }) {
  const t = useType();
  return (
    <View style={[styles.pill, style]}>
      <Text style={{ fontFamily: fonts.black, fontSize: t.small, color: colors.primaryInk }}>{label}</Text>
    </View>
  );
}

/** Two-option toggle styled as in the design: dark selected half on an olive track. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const t = useType();
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segmentItem, on && { backgroundColor: colors.primary }]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.black, fontSize: Math.min(t.small, 16), color: colors.primaryInk }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Card with a centred bold title and a rule beneath it, as on the Metrics screens. */
export function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  const t = useType();
  return (
    <View style={styles.chartCard}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.black, fontSize: t.small, color: colors.black, textAlign: 'center' }}>
        {title}
      </Text>
      <View style={styles.rule} />
      {children}
    </View>
  );
}

export function ErrorText({ message }: { message: string | null }) {
  const t = useType();
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: t.small, fontFamily: fonts.medium, marginTop: 8 }}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  inner: { flex: 1, padding: 22, gap: 18, width: '100%', maxWidth: 720, alignSelf: 'center' },
  card: {
    backgroundColor: colors.cream,
    borderRadius: 10,
    padding: 18,
    gap: 12,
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
  back: { width: 44, height: 44, justifyContent: 'center', marginLeft: -6, marginBottom: -8 },
  pill: {
    backgroundColor: colors.olive,
    borderRadius: radius,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  segment: { flexDirection: 'row', backgroundColor: colors.olive, borderRadius: radius, padding: 0 },
  segmentItem: { flex: 1, minHeight: 44, borderRadius: radius, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  chartCard: { backgroundColor: colors.cream, borderRadius: 10, padding: 16, gap: 10 },
  rule: { height: 1, backgroundColor: colors.ink, opacity: 0.6, marginBottom: 4 },
});
