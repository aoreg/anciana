import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { api } from '@/api/client';
import type { Alert, PatientRow } from '@/api/types';
import { BigButton, Body, Card, Screen, Title, useType } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/theme';

export default function Patients() {
  const { user, signOut } = useAuth();
  const t = useType();
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);

  const load = useCallback(() => {
    api.patients().then((r) => {
      setPatients(r.patients);
      setAlerts(r.alerts);
    });
  }, []);
  useFocusEffect(load);

  const nameOf = (id: number) => patients.find((p) => p.id === id)?.name ?? 'Someone';

  return (
    <Screen>
      <Title>{user?.role === 'provider' ? 'My patients' : 'My family'}</Title>
      {alerts.map((a) => (
        <Card key={a.id} style={{ borderColor: colors.danger, borderWidth: 2 }}>
          <Text style={{ fontSize: t.body, fontWeight: '700', color: colors.danger }}>
            {nameOf(a.user_id)} may need a check-in
          </Text>
          <Body soft>“{a.transcript}”</Body>
          <BigButton kind="secondary" label="Mark as handled" onPress={() => api.acknowledgeAlert(a.id).then(load)} />
        </Card>
      ))}
      {patients.map((p) => (
        <Pressable key={p.id} accessibilityRole="button" onPress={() => router.push(`/patient/${p.id}`)}>
          <Card>
            <Text style={{ fontSize: t.body, fontWeight: '700', color: colors.ink }}>{p.name}</Text>
            <Body soft>
              {p.relationship ? `${p.relationship} · ` : ''}
              {p.summary.sessions_this_week} sessions this week · last {p.summary.last_session ?? 'never'}
            </Body>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {Object.entries(p.levels).map(([d, lvl]) => (
                <Text key={d} style={{ fontSize: t.small, color: colors.inkSoft }}>
                  {d} {lvl}
                </Text>
              ))}
            </View>
          </Card>
        </Pressable>
      ))}
      {patients.length === 0 && <Body soft>No one is linked to your account yet.</Body>}
      <BigButton kind="quiet" label="Sign out" onPress={async () => { await signOut(); router.replace('/login'); }} />
    </Screen>
  );
}
