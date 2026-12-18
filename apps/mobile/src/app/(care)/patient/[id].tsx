import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { api } from '@/api/client';
import type { Progress } from '@/api/types';
import { ProgressView } from '@/components/ProgressView';
import { BigButton, Body, Screen, Title } from '@/components/ui';

export default function PatientDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [progress, setProgress] = useState<Progress | null>(null);
  useEffect(() => {
    api.patientProgress(Number(id)).then(setProgress);
  }, [id]);
  return (
    <Screen>
      <Title>{progress?.user.name ?? 'Progress'}</Title>
      {progress ? <ProgressView progress={progress} /> : <Body soft>Loading…</Body>}
      <BigButton kind="secondary" label="Back" onPress={() => router.back()} />
    </Screen>
  );
}
