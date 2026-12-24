import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import { api } from '@/api/client';
import type { Progress } from '@/api/types';
import {
  AccuracyConsistency,
  PerformanceRanking,
  QuestionBreakdown,
  SessionFrequency,
  SessionsToDate,
  SpeedGauge,
  type Period,
} from '@/components/MetricCharts';
import { BackButton, BigButton, Body, Screen, Segmented } from '@/components/ui';
import { colors } from '@/lib/theme';

const CARDS = [SessionsToDate, SessionFrequency, QuestionBreakdown, PerformanceRanking, AccuracyConsistency, SpeedGauge];

/** Metrics: Monthly / Annual toggle over a swipeable row of chart cards, as in the design. */
export default function Metrics() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [period, setPeriod] = useState<Period>('month');
  const [page, setPage] = useState(0);
  const pager = useRef<ScrollViewInstance>(null);
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width, 720) - 44;

  useFocusEffect(
    useCallback(() => {
      api.progress().then(setProgress).catch(() => setProgress(null));
    }, []),
  );

  const goTo = (i: number) => {
    pager.current?.scrollTo({ x: i * cardWidth, animated: true });
    setPage(i);
  };

  return (
    <Screen tabs>
      <BackButton />
      <Segmented
        options={[
          { value: 'month', label: 'Monthly Progress' },
          { value: 'year', label: 'Annual Progress' },
        ]}
        value={period}
        onChange={setPeriod}
      />
      {progress ? (
        <>
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / cardWidth))}
            style={{ marginTop: 24 }}
          >
            {CARDS.map((Card, i) => (
              <View key={i} style={{ width: cardWidth }}>
                <Card progress={progress} period={period} />
              </View>
            ))}
          </ScrollView>
          <View style={styles.dots} accessibilityRole="adjustable" accessibilityLabel={`Chart ${page + 1} of ${CARDS.length}`}>
            {CARDS.map((_, i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`Show chart ${i + 1}`}
                hitSlop={8}
                onPress={() => goTo(i)}
                style={[styles.dot, i === page && styles.dotOn]}
              />
            ))}
          </View>
          <BigButton kind="secondary" label="Milestones" onPress={() => router.push('/milestones')} />
        </>
      ) : (
        <Body soft>Loading…</Body>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 14, paddingVertical: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1, borderColor: colors.black },
  dotOn: { backgroundColor: colors.black },
});
