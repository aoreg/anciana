import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { api } from '@/api/client';
import type { Progress } from '@/api/types';
import { DomainCard } from '@/components/DomainCard';
import { MetricsPanel } from '@/components/MetricsPanel';
import { MilestonesPanel } from '@/components/MilestonesPanel';
import { BackButton, Body, Screen, Title, useType } from '@/components/ui';
import { colors, fonts } from '@/lib/theme';

/** Caretaker view of one participant: every metric the participant app does not show. */
export default function PatientDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useType();
  const [progress, setProgress] = useState<Progress | null>(null);
  useEffect(() => {
    api.patientProgress(Number(id)).then(setProgress);
  }, [id]);

  const section = (label: string) => (
    <Text accessibilityRole="header" style={{ fontFamily: fonts.black, fontSize: t.body, color: colors.ink, marginTop: 12 }}>
      {label}
    </Text>
  );

  return (
    <Screen>
      <BackButton />
      <Title>{progress?.user.name ?? 'Progress'}</Title>
      {progress ? (
        <>
          <Body soft>
            {progress.summary.day_streak}-day streak · {progress.summary.sessions_this_week} sessions this week · last{' '}
            {progress.summary.last_session ?? 'never'}
          </Body>
          {section('Metrics')}
          <MetricsPanel progress={progress} />
          {section('Milestones')}
          <MilestonesPanel progress={progress} />
          {section('Difficulty level by skill')}
          {progress.domains.map((d) => (
            <DomainCard key={d.domain} d={d} />
          ))}
        </>
      ) : (
        <Body soft>Loading…</Body>
      )}
    </Screen>
  );
}
