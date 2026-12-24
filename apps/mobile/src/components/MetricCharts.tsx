import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import type { Bucket, Progress } from '@/api/types';
import { colors, DOMAIN_COLORS, fonts } from '@/lib/theme';

import { ChartCard, useType } from './ui';

// The six Metrics cards from the Figma design, drawn from real progress data.

export type Period = 'month' | 'year';

const DOMAIN_ORDER = ['memory', 'attention', 'executive', 'language', 'visual'];
const SHORT: Record<string, string> = {
  memory: 'Memory',
  attention: 'Attention',
  executive: 'Executive',
  language: 'Language',
  visual: 'Visual',
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pct = (v: number | null | undefined) => (v == null ? '–' : `${Math.round(v * 100)}%`);
const parse = (iso: string) => new Date(`${iso}T12:00:00`);

export function bucketLabel(b: Bucket, period: Period) {
  const s = parse(b.start);
  if (period === 'year') return MONTHS[s.getMonth()];
  const e = parse(b.end);
  return s.getMonth() === e.getMonth()
    ? `${MONTHS[s.getMonth()]} ${s.getDate()}–${e.getDate()}`
    : `${MONTHS[s.getMonth()]} ${s.getDate()}–${MONTHS[e.getMonth()]} ${e.getDate()}`;
}

export function bucketsFor(progress: Progress, period: Period) {
  return period === 'month' ? progress.weekly : progress.monthly;
}

function sum(buckets: Bucket[], key: 'sessions' | 'minutes' | 'active_days') {
  return buckets.reduce((n, b) => n + b[key], 0);
}

/** Pool per-domain attempts and accuracy across the period. */
function domainTotals(buckets: Bucket[]) {
  return DOMAIN_ORDER.map((d) => {
    let attempts = 0;
    let correct = 0;
    for (const b of buckets) {
      const x = b.domains[d];
      if (x && x.accuracy != null) {
        attempts += x.attempts;
        correct += x.accuracy * x.attempts;
      }
    }
    return { domain: d, attempts, accuracy: attempts ? correct / attempts : null };
  });
}

function Empty() {
  const t = useType();
  return <Text style={[styles.empty, { fontSize: t.small }]}>No sessions in this period yet.</Text>;
}

// ---------------------------------------------------------------- 1. Session to date

export function SessionsToDate({ progress, period }: { progress: Progress; period: Period }) {
  const t = useType();
  const buckets = bucketsFor(progress, period);
  const sessions = sum(buckets, 'sessions');
  const streak = progress.summary.day_streak;
  return (
    <ChartCard title="Sessions To Date">
      <View style={styles.hero} accessible accessibilityLabel={`${sessions} sessions this ${period}`}>
        <Text style={[styles.heroNum, { fontSize: t.hero * 1.6 }]}>{sessions}</Text>
        <Text style={[styles.heroSub, { fontSize: t.small }]}>
          {period === 'month' ? 'sessions in the last 5 weeks' : 'sessions in the last 12 months'}
        </Text>
        <Text style={[styles.heroMsg, { fontSize: t.body }]}>
          {streak > 1 ? `${streak} days on streak! Keep it going!` : 'Start a streak today!'}
        </Text>
        <Text style={[styles.heroSub, { fontSize: t.small }]}>{sum(buckets, 'minutes')} minutes of training</Text>
      </View>
    </ChartCard>
  );
}

// ---------------------------------------------------------------- 2. Session frequency

export function SessionFrequency({ progress, period }: { progress: Progress; period: Period }) {
  const t = useType();
  const buckets = period === 'month' ? progress.weekly : progress.monthly.slice(-6);
  const target = period === 'month' ? 5 : 20; // active days per week / per month
  return (
    <ChartCard title="Session Frequency">
      <View style={styles.freqGrid}>
        {buckets.map((b) => {
          const met = b.active_days >= target;
          return (
            <View key={b.start} style={styles.freqCol} accessible accessibilityLabel={`${bucketLabel(b, period)}: ${b.active_days} active days, ${b.minutes} minutes`}>
              <View style={[styles.freqPill, { backgroundColor: met ? colors.olive : colors.missed }]}>
                <Text style={[styles.freqPillText, { color: met ? colors.primaryInk : colors.black }]} numberOfLines={1}>
                  {bucketLabel(b, period)}
                </Text>
              </View>
              {b.active_days > 0 ? (
                <Image source={require('../../assets/design/check.png')} style={styles.check} />
              ) : (
                <View style={[styles.check, styles.checkEmpty]} />
              )}
              <Text style={styles.freqNote}>
                {met ? 'On target!' : b.active_days > 0 ? 'Check in once daily!' : 'No check-ins'}
              </Text>
              <Text style={[styles.freqDays, { fontSize: t.small }]}>{b.active_days}</Text>
              <Text style={styles.freqUnit}>days</Text>
              <Text style={[styles.freqDays, { fontSize: t.small }]}>{b.minutes}</Text>
              <Text style={styles.freqUnit}>min</Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.caption}>
        Green: {target}+ active days {period === 'month' ? 'that week' : 'that month'}. Days trained, then minutes.
      </Text>
    </ChartCard>
  );
}

// ---------------------------------------------------------------- 3. Training questions breakdown (donut)

export function QuestionBreakdown({ progress, period }: { progress: Progress; period: Period }) {
  const totals = domainTotals(bucketsFor(progress, period)).filter((d) => d.attempts > 0);
  const all = totals.reduce((n, d) => n + d.attempts, 0);
  const size = 190;
  const r = 70;
  const stroke = 34;
  let angle = -Math.PI / 2;
  const arc = (a0: number, a1: number) => {
    const p = (a: number) => `${size / 2 + r * Math.cos(a)} ${size / 2 + r * Math.sin(a)}`;
    return `M ${p(a0)} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`;
  };
  return (
    <ChartCard title="Training Questions Breakdown">
      {all === 0 ? (
        <Empty />
      ) : (
        <>
          <View style={{ alignItems: 'center' }} accessible accessibilityLabel={totals.map((d) => `${SHORT[d.domain]} ${Math.round((d.attempts / all) * 100)}%`).join(', ')}>
            <Svg width={size} height={size}>
              <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.cream} strokeWidth={stroke} />
              {totals.map((d) => {
                const share = d.attempts / all;
                const a0 = angle;
                const a1 = angle + share * Math.PI * 2;
                angle = a1;
                const mid = (a0 + a1) / 2;
                const gap = totals.length > 1 ? 0.02 : 0;
                return (
                  <G key={d.domain}>
                    <Path d={arc(a0 + gap, Math.min(a1 - gap, a0 + Math.PI * 2 - 0.001))} stroke={DOMAIN_COLORS[d.domain]} strokeWidth={stroke} fill="none" />
                    {share >= 0.08 && (
                      <SvgText fontFamily={fonts.regular} x={size / 2 + r * Math.cos(mid)} y={size / 2 + r * Math.sin(mid) + 5} fontSize={13} fontWeight="900" fill={colors.black} textAnchor="middle">
                        {`${Math.round(share * 100)}%`}
                      </SvgText>
                    )}
                  </G>
                );
              })}
            </Svg>
          </View>
          <Legend items={totals.map((d) => ({ color: DOMAIN_COLORS[d.domain], label: SHORT[d.domain] }))} />
        </>
      )}
    </ChartCard>
  );
}

// ---------------------------------------------------------------- 4. Performance ranking (horizontal bars)

export function PerformanceRanking({ progress, period, title = 'Breakdown Performance Ranking' }: { progress: Progress; period: Period; title?: string }) {
  const rows = domainTotals(bucketsFor(progress, period))
    .filter((d) => d.accuracy != null)
    .sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0));
  return (
    <ChartCard title={title}>
      {rows.length === 0 ? <Empty /> : <RankingBars rows={rows.map((r) => ({ key: r.domain, label: SHORT[r.domain], value: r.accuracy ?? 0 }))} />}
    </ChartCard>
  );
}

export function RankingBars({ rows }: { rows: { key: string; label: string; value: number }[] }) {
  const t = useType();
  return (
    <View style={{ gap: 12, paddingVertical: 4 }}>
      {rows.map((r) => (
        <View key={r.key} style={styles.rankRow} accessible accessibilityLabel={`${r.label}: ${pct(r.value)} correct`}>
          <Text style={[styles.rankLabel, { fontSize: t.tiny }]} numberOfLines={1}>
            {r.label}
          </Text>
          <View style={styles.rankTrack}>
            <View style={[styles.rankBar, { width: `${Math.max(r.value * 100, 2)}%`, backgroundColor: DOMAIN_COLORS[r.key] ?? colors.olive }]} />
          </View>
          <Text style={[styles.rankValue, { fontSize: t.tiny }]}>{pct(r.value)}</Text>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- 5. Accuracy & consistency (bars + line)

export function AccuracyConsistency({ progress, period }: { progress: Progress; period: Period }) {
  const buckets = period === 'month' ? progress.weekly : progress.monthly.slice(-6);
  const W = 320;
  const H = 190;
  const L = 34;
  const B = 26;
  const T = 18;
  const plotH = H - B - T;
  const step = (W - L) / buckets.length;
  const y = (v: number) => T + plotH * (1 - v);
  const line = buckets
    .map((b, i) => (b.consistency == null ? null : `${L + step * (i + 0.5)},${y(b.consistency)}`))
    .filter(Boolean)
    .join(' ');
  const any = buckets.some((b) => b.accuracy != null);
  return (
    <ChartCard title="Accuracy & Consistency Metrics">
      {!any ? (
        <Empty />
      ) : (
        <>
          <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
            {[0, 0.25, 0.5, 0.75, 1].map((g) => (
              <G key={g}>
                <Line x1={L} x2={W} y1={y(g)} y2={y(g)} stroke={colors.hairline} strokeWidth={1} />
                <SvgText fontFamily={fonts.regular} x={L - 6} y={y(g) + 4} fontSize={10} fill={colors.inkSoft} textAnchor="end">
                  {`${g * 100}%`}
                </SvgText>
              </G>
            ))}
            {buckets.map((b, i) => {
              const x = L + step * i + step * 0.22;
              const w = step * 0.56;
              return (
                <G key={b.start}>
                  {b.accuracy != null && (
                    <>
                      <Rect x={x} y={y(b.accuracy)} width={w} height={plotH * b.accuracy} rx={3} fill="#5B9BD5" />
                      <SvgText fontFamily={fonts.regular} x={x + w / 2} y={y(b.accuracy) - 4} fontSize={10} fontWeight="700" fill="#2F6FB5" textAnchor="middle">
                        {pct(b.accuracy)}
                      </SvgText>
                    </>
                  )}
                  <SvgText fontFamily={fonts.regular} x={x + w / 2} y={H - 8} fontSize={9.5} fill={colors.ink} textAnchor="middle">
                    {bucketLabel(b, period)}
                  </SvgText>
                </G>
              );
            })}
            {line && <Polyline points={line} fill="none" stroke="#70AD47" strokeWidth={2} strokeLinejoin="round" />}
            {buckets.map((b, i) =>
              b.consistency == null ? null : (
                <Circle key={b.start} cx={L + step * (i + 0.5)} cy={y(b.consistency)} r={4} fill="#70AD47" stroke={colors.cream} strokeWidth={2} />
              ),
            )}
          </Svg>
          <Legend
            items={[
              { color: '#5B9BD5', label: 'Accuracy' },
              { color: '#70AD47', label: 'Consistency (steady pacing)', line: true },
            ]}
          />
        </>
      )}
    </ChartCard>
  );
}

// ---------------------------------------------------------------- 6. Response speed gauge

const SPEED_BANDS = [
  { max: 0.4, color: '#E03C31', label: 'Taking a while' },
  { max: 0.6, color: '#EE9B2F', label: 'A little slow' },
  { max: 0.8, color: '#F6C531', label: 'Okay pace' },
  { max: 1.01, color: '#2BA55E', label: 'Good pace' },
];

export function SpeedGauge({ progress, period }: { progress: Progress; period: Period }) {
  const t = useType();
  const buckets = bucketsFor(progress, period).filter((b) => b.speed != null);
  const weight = buckets.reduce((n, b) => n + b.sessions, 0);
  const speed = weight ? buckets.reduce((n, b) => n + (b.speed ?? 0) * b.sessions, 0) / weight : null;
  const W = 260;
  const cx = W / 2;
  const cy = 130;
  const R = 110;
  const band = (a: number, b: number) => {
    const p = (v: number, r: number) => {
      const ang = Math.PI * (1 - v);
      return `${cx + r * Math.cos(ang)} ${cy - r * Math.sin(ang)}`;
    };
    return `M ${p(a, R)} A ${R} ${R} 0 0 1 ${p(b, R)} L ${p(b, R - 44)} A ${R - 44} ${R - 44} 0 0 0 ${p(a, R - 44)} Z`;
  };
  const current = speed == null ? null : SPEED_BANDS.find((b) => speed < b.max);
  const needle = speed == null ? null : Math.PI * (1 - Math.min(Math.max(speed, 0), 1));
  return (
    <ChartCard title="Response Speed Indicator">
      {speed == null ? (
        <Empty />
      ) : (
        <>
          <View style={{ alignItems: 'center' }} accessible accessibilityLabel={`Response speed: ${current?.label}`}>
            <Svg width={W} height={cy + 16}>
              {SPEED_BANDS.map((b, i) => (
                <Path key={b.label} d={band(i === 0 ? 0 : SPEED_BANDS[i - 1].max, Math.min(b.max, 1))} fill={b.color} stroke={colors.cream} strokeWidth={2} />
              ))}
              {needle != null && (
                <>
                  <Line x1={cx} y1={cy} x2={cx + (R - 18) * Math.cos(needle)} y2={cy - (R - 18) * Math.sin(needle)} stroke="#0E3150" strokeWidth={9} strokeLinecap="round" />
                  <Circle cx={cx} cy={cy} r={14} fill="#0E3150" />
                </>
              )}
            </Svg>
            <Text style={[styles.gaugeLabel, { fontSize: t.body }]}>{current?.label}</Text>
          </View>
          <Legend items={SPEED_BANDS.map((b) => ({ color: b.color, label: b.label }))} />
          <Text style={styles.caption}>How quickly answers come compared with the expected time for each exercise.</Text>
        </>
      )}
    </ChartCard>
  );
}

// ---------------------------------------------------------------- shared

function Legend({ items }: { items: { color: string; label: string; line?: boolean }[] }) {
  return (
    <View style={styles.legend}>
      {items.map((i) => (
        <View key={i.label} style={styles.legendItem}>
          <View style={[i.line ? styles.keyLine : styles.keySwatch, { backgroundColor: i.color }]} />
          <Text style={styles.legendText}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: fonts.regular, color: colors.inkSoft, textAlign: 'center', paddingVertical: 32 },
  hero: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  heroNum: { fontFamily: fonts.black, color: colors.black },
  heroSub: { fontFamily: fonts.regular, color: colors.inkSoft },
  heroMsg: { fontFamily: fonts.black, color: colors.black, marginTop: 12, textAlign: 'center' },
  freqGrid: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  freqCol: { flex: 1, alignItems: 'center', gap: 6 },
  freqPill: { borderRadius: 20, paddingHorizontal: 4, paddingVertical: 3, alignSelf: 'stretch', alignItems: 'center' },
  freqPillText: { fontFamily: fonts.black, fontSize: 9 },
  check: { width: 22, height: 22 },
  checkEmpty: { borderRadius: 11, borderWidth: 2, borderColor: colors.hairline },
  freqNote: { fontFamily: fonts.black, fontSize: 9.5, color: colors.black, textAlign: 'center', minHeight: 24 },
  freqDays: { fontFamily: fonts.black, color: colors.black, marginTop: 4 },
  freqUnit: { fontFamily: fonts.regular, fontSize: 10, color: colors.inkSoft, marginTop: -6 },
  caption: { fontFamily: fonts.regular, fontSize: 12, color: colors.inkSoft, textAlign: 'center' },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rankLabel: { width: 88, fontFamily: fonts.medium, color: colors.ink, textAlign: 'right' },
  rankTrack: { flex: 1, height: 16, justifyContent: 'center' },
  rankBar: { height: 16, borderRadius: 3 },
  rankValue: { width: 40, fontFamily: fonts.black, color: colors.ink },
  gaugeLabel: { fontFamily: fonts.black, color: colors.ink, marginTop: -4 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, columnGap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keySwatch: { width: 14, height: 10, borderRadius: 2 },
  keyLine: { width: 16, height: 2 },
  legendText: { fontFamily: fonts.medium, fontSize: 12, color: colors.ink },
});
