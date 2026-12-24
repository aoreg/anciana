import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { api } from '@/api/client';
import type { Progress } from '@/api/types';
import { BigButton, Body, Card, Screen, Stat, useType } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { getItem } from '@/lib/storage';
import { colors } from '@/lib/theme';

import { WELCOMED_KEY } from './welcome';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const { user } = useAuth();
  const t = useType();
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    getItem(WELCOMED_KEY).then((v) => {
      if (!v) router.replace('/welcome');
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      api.progress().then(setProgress).catch(() => setProgress(null));
    }, []),
  );

  const first = user?.name.split(' ')[0] ?? '';
  const today = new Date().toISOString().slice(0, 10);
  const doneToday = progress?.summary.last_session === today;

  return (
    <Screen>
      <View style={{ gap: 4, marginTop: 12 }}>
        <Text style={{ fontSize: t.hero, fontWeight: '800', color: colors.ink }}>
          {greeting()}, {first}
        </Text>
        <Body soft>{doneToday ? "You've done today's session. Lovely work." : 'Ready for a few minutes of brain exercise?'}</Body>
      </View>

      <BigButton
        icon="🎙"
        label={doneToday ? 'Practise again' : "Start today's session"}
        onPress={() => router.push('/session')}
        accessibilityHint="Starts a spoken session of about 15 minutes"
      />

      {progress && (
        <Card>
          <View style={{ flexDirection: 'row' }}>
            <Stat value={String(progress.summary.day_streak)} label="day streak" />
            <Stat value={String(progress.summary.sessions_this_week)} label="sessions this week" />
            <Stat value={String(progress.summary.total_minutes)} label="minutes in total" />
          </View>
        </Card>
      )}

      <BigButton kind="secondary" icon="📈" label="My progress" onPress={() => router.push('/progress')} />
      <BigButton kind="secondary" icon="⚙️" label="Settings" onPress={() => router.push('/settings')} />
    </Screen>
  );
}
