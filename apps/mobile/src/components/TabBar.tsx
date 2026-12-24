import { router, usePathname } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts } from '@/lib/theme';

const TABS = [
  { href: '/home', label: 'Today', icon: require('../../assets/design/tab-today.png') },
  { href: '/progress', label: 'Metrics', icon: require('../../assets/design/tab-metrics.png') },
  { href: '/you', label: 'You', icon: require('../../assets/design/tab-you.png') },
] as const;

const SECTION: Record<string, string> = {
  '/home': '/home',
  '/progress': '/progress',
  '/milestones': '/progress',
  '/you': '/you',
  '/settings': '/you',
  '/contacts': '/you',
};

export function TabBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const active = SECTION[path] ?? '/home';
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.href === active;
        return (
          <Pressable
            key={t.href}
            accessibilityRole="tab"
            accessibilityLabel={t.label}
            accessibilityState={{ selected: on }}
            onPress={() => !on && router.replace(t.href)}
            style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Image source={t.icon} style={[styles.icon, { opacity: on ? 1 : 0.55 }]} />
            <Text style={[styles.label, on && { fontFamily: fonts.black }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
    paddingTop: 10,
  },
  tab: { flex: 1, alignItems: 'center', gap: 4, minHeight: 56, justifyContent: 'center' },
  icon: { width: 35, height: 35 },
  label: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
});
