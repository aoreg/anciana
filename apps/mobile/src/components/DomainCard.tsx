import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import type { DomainProgress } from '@/api/types';
import { colors, DOMAIN_COLORS } from '@/lib/theme';

import { Card, useType } from './ui';

const W = 280;
const H = 64;

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const xs = values.map((_, i) => (i / (values.length - 1)) * (W - 8) + 4);
  const ys = values.map((v) => H - 4 - (v / 10) * (H - 8));
  const points = xs.map((x, i) => `${x},${ys[i]}`).join(' ');
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <Polyline points={points} fill="none" stroke={color} strokeWidth={3} strokeLinejoin="round" />
      <Circle cx={xs[xs.length - 1]} cy={ys[ys.length - 1]} r={5} fill={color} />
    </Svg>
  );
}

const ENCOURAGEMENT: [number, string][] = [
  [0.8, 'Going strongly'],
  [0.6, 'Steady progress'],
  [0, 'Building up'],
];

export function DomainCard({ d }: { d: DomainProgress }) {
  const t = useType();
  const color = DOMAIN_COLORS[d.domain] ?? colors.primary;
  const levels = d.series.map((p) => p.level);
  const note = d.recent_accuracy == null ? 'Not practised yet' : ENCOURAGEMENT.find(([min]) => (d.recent_accuracy ?? 0) >= min)![1];
  return (
    <Card>
      <View style={styles.row}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={{ fontSize: t.body, fontWeight: '700', color: colors.ink, flex: 1 }}>{d.label}</Text>
        <Text
          accessibilityLabel={`Level ${d.level} of 10`}
          style={{ fontSize: t.small, fontWeight: '700', color }}
        >
          Level {d.level}/10
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${d.level * 10}%`, backgroundColor: color }]} />
      </View>
      <Sparkline values={levels} color={color} />
      <Text style={{ fontSize: t.small, color: colors.inkSoft }}>
        {note}
        {d.attempts ? ` · ${d.attempts} exercises` : ''}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  track: { height: 12, borderRadius: 6, backgroundColor: colors.chip, overflow: 'hidden' },
  fill: { height: 12, borderRadius: 6 },
});
