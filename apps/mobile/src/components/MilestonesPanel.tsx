import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Progress } from '@/api/types';
import { colors, fonts, radius } from '@/lib/theme';

import { RankingBars } from './MetricCharts';
import { Segmented, useType } from './ui';

type Tab = 'skills' | 'strengths';
const pct = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`);
const mean = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Skill-by-skill progress and strengths, from the Figma Milestones screens. Caretaker flow only. */
export function MilestonesPanel({ progress }: { progress: Progress }) {
  const t = useType();
  const [tab, setTab] = useState<Tab>('skills');
  const domains = progress.domains;
  const scored = domains
    .filter((d) => d.recent_accuracy != null)
    .sort((a, b) => (b.recent_accuracy ?? 0) - (a.recent_accuracy ?? 0));
  const rows = [
    { label: 'Accuracy of Speech', value: pct(mean(domains.map((d) => d.recent_accuracy))) },
    { label: 'Consistency of Speech', value: pct(mean(domains.map((d) => d.consistency))) },
    ...domains.map((d) => ({ label: `${d.label} · level ${d.level}`, value: pct(d.recent_accuracy) })),
  ];

  return (
    <View style={{ gap: 12 }}>
      <Segmented
        options={[
          { value: 'skills', label: 'Skill Progress' },
          { value: 'strengths', label: 'Strengths' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'skills' ? (
        <View>
          <View style={styles.headRow}>
            <Text style={[styles.head, { fontSize: t.small }]}>Cognitive Skill</Text>
            <Text style={[styles.head, { fontSize: t.small }]}>Recent accuracy</Text>
          </View>
          {rows.map((r) => (
            <View key={r.label} style={styles.row} accessible accessibilityLabel={`${r.label}: ${r.value}`}>
              <Text style={[styles.cell, { fontSize: t.small }]}>{r.label}</Text>
              <Text style={[styles.value, { fontSize: t.body }]}>{r.value}</Text>
            </View>
          ))}
        </View>
      ) : scored.length === 0 ? (
        <Text style={[styles.cell, { fontSize: t.small }]}>No exercises completed yet.</Text>
      ) : (
        <View style={{ gap: 14 }}>
          <Text style={[styles.sectionTitle, { fontSize: t.small }]}>Overall Performance</Text>
          <View style={styles.framed}>
            <RankingBars
              rows={[...scored].reverse().map((d) => ({ key: d.domain, label: d.label.split(' ')[0], value: d.recent_accuracy ?? 0 }))}
            />
          </View>
          <Text style={[styles.sectionTitle, { fontSize: t.small }]}>Best Performance Area</Text>
          <View style={styles.framedPill}>
            <Text style={[styles.pillText, { fontSize: t.small }]}>{scored[0].label}</Text>
          </View>
          <Text style={[styles.sectionTitle, { fontSize: t.small }]}>Room For Improvement</Text>
          <View style={styles.framedPill}>
            <Text style={[styles.pillText, { fontSize: t.small }]}>{scored[scored.length - 1].label}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 10 },
  head: { fontFamily: fonts.black, color: colors.black },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.cream,
    minHeight: 54,
    paddingHorizontal: 20,
    marginBottom: 2,
  },
  cell: { fontFamily: fonts.regular, color: colors.black, flex: 1 },
  value: { fontFamily: fonts.regular, color: colors.black },
  sectionTitle: { fontFamily: fonts.black, color: colors.black, textAlign: 'center' },
  framed: { borderWidth: 2, borderColor: '#5A5A5A', borderRadius: 10, backgroundColor: colors.cream, padding: 14 },
  framedPill: {
    borderWidth: 2,
    borderColor: '#5A5A5A',
    borderRadius: radius / 2,
    backgroundColor: colors.cream,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -8,
  },
  pillText: { fontFamily: fonts.black, color: colors.black, textTransform: 'uppercase', letterSpacing: 1 },
});
