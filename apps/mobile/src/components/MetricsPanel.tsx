import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';

import type { Progress } from '@/api/types';
import { colors } from '@/lib/theme';

import {
  AccuracyConsistency,
  PerformanceRanking,
  QuestionBreakdown,
  SessionFrequency,
  SessionsToDate,
  SpeedGauge,
  type Period,
} from './MetricCharts';
import { Segmented } from './ui';

const CARDS = [SessionsToDate, SessionFrequency, QuestionBreakdown, PerformanceRanking, AccuracyConsistency, SpeedGauge];

/** Monthly / Annual toggle over a swipeable row of the six chart cards. Caretaker flow only. */
export function MetricsPanel({ progress }: { progress: Progress }) {
  const [period, setPeriod] = useState<Period>('month');
  const [page, setPage] = useState(0);
  const pager = useRef<ScrollViewInstance>(null);
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width, 720) - 44;

  const goTo = (i: number) => {
    pager.current?.scrollTo({ x: i * cardWidth, animated: true });
    setPage(i);
  };

  return (
    <View style={{ gap: 12 }}>
      <Segmented
        options={[
          { value: 'month', label: 'Monthly Progress' },
          { value: 'year', label: 'Annual Progress' },
        ]}
        value={period}
        onChange={setPeriod}
      />
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / cardWidth))}
      >
        {CARDS.map((Card, i) => (
          <View key={i} style={{ width: cardWidth }}>
            <Card progress={progress} period={period} />
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots} accessibilityLabel={`Chart ${page + 1} of ${CARDS.length}`}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 14, paddingVertical: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1, borderColor: colors.black },
  dotOn: { backgroundColor: colors.black },
});
