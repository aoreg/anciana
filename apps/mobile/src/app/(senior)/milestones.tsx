import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '@/api/client';
import type { Progress } from '@/api/types';
import { RankingBars } from '@/components/MetricCharts';
import { BackButton, Body, ErrorText, Screen, Segmented, useType } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, fonts, radius } from '@/lib/theme';

type Tab = 'set' | 'progress';
const pct = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`);
const mean = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Milestones: skill-by-skill progress and a target date (Set Milestones), and strengths (Milestone Progress). */
export default function Milestones() {
  const { user, updateUser } = useAuth();
  const t = useType();
  const [tab, setTab] = useState<Tab>('set');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [target, setTarget] = useState(user?.settings.target_date ?? '');
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      api.progress().then(setProgress).catch(() => setProgress(null));
    }, []),
  );

  async function saveTarget() {
    if (target === (user?.settings.target_date ?? '')) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) {
      setError('Please write the date as YYYY-MM-DD, for example 2027-03-31.');
      return;
    }
    try {
      updateUser(await api.updateSettings({ target_date: target }));
      setError(null);
    } catch {
      setError('Could not save the date.');
    }
  }

  const domains = progress?.domains ?? [];
  const scored = domains.filter((d) => d.recent_accuracy != null).sort((a, b) => (b.recent_accuracy ?? 0) - (a.recent_accuracy ?? 0));
  const rows = progress
    ? [
        { label: 'Accuracy of Speech', value: pct(mean(domains.map((d) => d.recent_accuracy))) },
        { label: 'Consistency of Speech', value: pct(mean(domains.map((d) => d.consistency))) },
        ...domains.map((d) => ({ label: d.label, value: pct(d.recent_accuracy) })),
      ]
    : [];

  return (
    <Screen tabs>
      <BackButton />
      <Segmented
        options={[
          { value: 'set', label: 'Set Milestones' },
          { value: 'progress', label: 'Milestone Progress' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {!progress ? (
        <Body soft>Loading…</Body>
      ) : tab === 'set' ? (
        <View style={{ marginTop: 16 }}>
          <View style={styles.headRow}>
            <Text style={[styles.head, { fontSize: t.small }]}>Cognitive Skill</Text>
            <Text style={[styles.head, { fontSize: t.small }]}>Progress in %</Text>
          </View>
          {rows.map((r) => (
            <View key={r.label} style={styles.row} accessible accessibilityLabel={`${r.label}: ${r.value}`}>
              <Text style={[styles.cell, { fontSize: t.small }]}>{r.label}</Text>
              <Text style={[styles.value, { fontSize: t.body }]}>{r.value}</Text>
            </View>
          ))}
          <View style={styles.row}>
            <Text style={[styles.cell, { fontSize: t.small }]}>Reach Target By</Text>
            <TextInput
              value={target}
              onChangeText={setTarget}
              onBlur={saveTarget}
              onSubmitEditing={saveTarget}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.inkSoft}
              accessibilityLabel="Target date"
              style={[styles.value, styles.dateInput, { fontSize: t.small }]}
            />
          </View>
          <ErrorText message={error} />
          <Text style={styles.note}>Progress is the share of recent answers you got right in each skill.</Text>
        </View>
      ) : (
        <View style={{ gap: 18, marginTop: 16 }}>
          <Text style={[styles.sectionTitle, { fontSize: t.small }]}>Overall Performance</Text>
          <View style={styles.framed}>
            <RankingBars rows={[...scored].reverse().map((d) => ({ key: d.domain, label: d.label.split(' ')[0], value: d.recent_accuracy ?? 0 }))} />
          </View>
          {scored.length > 0 && (
            <>
              <Text style={[styles.sectionTitle, { fontSize: t.small }]}>Best Performance Area</Text>
              <View style={styles.framedPill}>
                <Text style={[styles.pillText, { fontSize: t.small }]}>{scored[0].label}</Text>
              </View>
              <Text style={[styles.sectionTitle, { fontSize: t.small }]}>Room For Improvement</Text>
              <View style={styles.framedPill}>
                <Text style={[styles.pillText, { fontSize: t.small }]}>{scored[scored.length - 1].label}</Text>
              </View>
            </>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8, paddingBottom: 12 },
  head: { fontFamily: fonts.black, color: colors.black },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.cream,
    minHeight: 58,
    paddingHorizontal: 24,
    marginBottom: 2,
  },
  cell: { fontFamily: fonts.regular, color: colors.black, flex: 1 },
  value: { fontFamily: fonts.regular, color: colors.black },
  dateInput: { width: 120, textAlign: 'right', paddingVertical: 8 },
  note: { fontFamily: fonts.regular, fontSize: 13, color: colors.inkSoft, marginTop: 12 },
  sectionTitle: { fontFamily: fonts.black, color: colors.black, textAlign: 'center', letterSpacing: 0.4 },
  framed: { borderWidth: 2, borderColor: '#5A5A5A', borderRadius: 10, backgroundColor: colors.cream, padding: 14 },
  framedPill: {
    borderWidth: 2,
    borderColor: '#5A5A5A',
    borderRadius: radius / 2,
    backgroundColor: colors.cream,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -10,
  },
  pillText: { fontFamily: fonts.black, color: colors.black, textTransform: 'uppercase', letterSpacing: 1 },
});
