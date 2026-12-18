import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { api } from '@/api/client';
import type { Progress } from '@/api/types';
import { ProgressView } from '@/components/ProgressView';
import { BigButton, Body, Screen, Title } from '@/components/ui';

export default function ProgressScreen() {
  const [progress, setProgress] = useState<Progress | null>(null);
  useFocusEffect(
    useCallback(() => {
      api.progress().then(setProgress).catch(() => setProgress(null));
    }, []),
  );
  return (
    <Screen>
      <Title>My progress</Title>
      <Body soft>Each skill has 10 levels. Anciana moves you up as you get stronger.</Body>
      {progress ? <ProgressView progress={progress} /> : <Body soft>Loading…</Body>}
      <BigButton kind="secondary" label="Back" onPress={() => router.back()} />
    </Screen>
  );
}
