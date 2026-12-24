import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import type { Progress } from '@/api/types';
import { BackButton, Body, ChartCard, Screen, useType } from '@/components/ui';
import { colors, fonts } from '@/lib/theme';

/** Participant metrics: the daily streak, nothing else. Detailed metrics live in the caretaker flow. */
export default function Streak() {
  const t = useType();
  const [progress, setProgress] = useState<Progress | null>(null);

  useFocusEffect(
    useCallback(() => {
      api.progress().then(setProgress).catch(() => setProgress(null));
    }, []),
  );

  const streak = progress?.summary.day_streak ?? 0;
  const today = new Date().toISOString().slice(0, 10);
  const doneToday = progress?.summary.last_session === today;
  const message =
    streak === 0 ? 'Do a session today to start your streak.' : doneToday ? 'On streak! Keep it going!' : 'Do a session today to keep it going!';

  return (
    <Screen tabs>
      <BackButton />
      {progress ? (
        <View style={styles.center}>
          <ChartCard title="Daily Streak">
            <View style={styles.hero} accessible accessibilityLabel={`${streak} day streak. ${message}`}>
              <Text style={[styles.number, { fontSize: t.hero * 2.4 }]}>{streak}</Text>
              <Text style={[styles.unit, { fontSize: t.body }]}>{streak === 1 ? 'day in a row' : 'days in a row'}</Text>
              <Text style={[styles.message, { fontSize: t.body }]}>{message}</Text>
            </View>
          </ChartCard>
        </View>
      ) : (
        <Body soft>Loading…</Body>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', paddingBottom: 40 },
  hero: { alignItems: 'center', gap: 6, paddingVertical: 40 },
  number: { fontFamily: fonts.black, color: colors.black },
  unit: { fontFamily: fonts.regular, color: colors.inkSoft },
  message: { fontFamily: fonts.black, color: colors.black, marginTop: 20, textAlign: 'center' },
});
