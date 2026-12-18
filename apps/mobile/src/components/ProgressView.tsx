import { View } from 'react-native';

import type { Progress } from '@/api/types';

import { DomainCard } from './DomainCard';
import { Card, Stat } from './ui';

export function ProgressView({ progress }: { progress: Progress }) {
  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row' }}>
          <Stat value={String(progress.summary.sessions_completed)} label="sessions" />
          <Stat value={String(progress.summary.day_streak)} label="day streak" />
          <Stat value={String(progress.summary.total_minutes)} label="minutes" />
        </View>
      </Card>
      {progress.domains.map((d) => (
        <DomainCard key={d.domain} d={d} />
      ))}
    </>
  );
}
