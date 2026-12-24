import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import type { Progress } from '@/api/types';
import { Screen, Wordmark, useType } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, fonts } from '@/lib/theme';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
}

/** Today: greet the user and start a session by tapping Anciana. */
export default function Today() {
  const { user } = useAuth();
  const t = useType();
  const greetSize = Math.min(t.title, 27);
  const [progress, setProgress] = useState<Progress | null>(null);

  useFocusEffect(
    useCallback(() => {
      api.progress().then(setProgress).catch(() => setProgress(null));
    }, []),
  );

  const first = user?.name.split(' ')[0] ?? '';
  const today = new Date().toISOString().slice(0, 10);
  const doneToday = progress?.summary.last_session === today;
  const streak = progress?.summary.day_streak ?? 0;

  return (
    <Screen tabs>
      <View style={styles.top}>
        <Wordmark />
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile" hitSlop={12} onPress={() => router.replace('/you')}>
          <Image source={require('../../../assets/design/profile-icon.png')} style={styles.profileIcon} />
        </Pressable>
      </View>

      <View style={styles.greetRow}>
        <Image source={require('../../../assets/design/user-photo.png')} style={styles.photo} accessibilityIgnoresInvertColors />
        <View style={{ flex: 1 }}>
          <Text style={[styles.greet, { fontSize: greetSize }]}>
            {greeting()} <Text style={{ color: colors.accent }}>{first}</Text>!
          </Text>
          <Text style={[styles.greet, { fontSize: greetSize }]}>{doneToday ? 'Lovely work today.' : 'Let’s get started.'}</Text>
        </View>
      </View>

      <View style={styles.coachWrap}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={doneToday ? 'Practise again with Anciana' : "Start today's session with Anciana"}
          accessibilityHint="Starts a spoken session of about 15 minutes"
          onPress={() => router.push('/session')}
          style={({ pressed }) => [styles.coachRing, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
        >
          <Image source={require('../../../assets/design/coach.png')} style={styles.coach} />
        </Pressable>
        <Text style={[styles.hint, { fontSize: t.small }]}>
          {doneToday ? 'Tap Anciana to practise again' : 'Tap Anciana to start today’s session'}
        </Text>
        {streak > 1 && <Text style={[styles.streak, { fontSize: t.tiny }]}>{streak}-day streak</Text>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  profileIcon: { width: 30, height: 31, borderRadius: 11, opacity: 0.5 },
  greetRow: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 4 },
  photo: { width: 91, height: 84, borderRadius: 42 },
  greet: { fontFamily: fonts.black, color: colors.ink, lineHeight: 34 },
  coachWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 24 },
  coachRing: {
    width: 250,
    height: 250,
    borderRadius: 125,
    borderWidth: 5,
    borderColor: colors.black,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coach: { width: 200, height: 200 },
  hint: { fontFamily: fonts.medium, color: colors.ink },
  streak: { fontFamily: fonts.black, color: colors.olive, textTransform: 'uppercase', letterSpacing: 0.8 },
});
