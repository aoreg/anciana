import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { api } from '@/api/client';
import { BackButton, BigButton, Body, Card, ErrorText, Screen, Title } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, fonts, radius } from '@/lib/theme';
import { speak } from '@/lib/voice';

const TEXT_SIZES = [
  { label: 'Large', value: 1.15 },
  { label: 'Larger', value: 1.3 },
  { label: 'Largest', value: 1.5 },
];

const SPEEDS = [
  { label: 'Slower', value: 0.75 },
  { label: 'Normal', value: 0.9 },
  { label: 'Faster', value: 1.05 },
];

export default function Settings() {
  const { user, textScale, speechRate, updateUser, signOut } = useAuth();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(user?.name ?? '');

  async function saveName() {
    if (!name.trim() || name.trim() === user?.name) return;
    try {
      updateUser(await api.updateProfile({ name: name.trim() }));
    } catch {
      setError('Could not save your name.');
    }
  }

  async function save(patch: { text_scale?: number; speech_rate?: number }) {
    try {
      updateUser(await api.updateSettings(patch));
      if (patch.speech_rate) speak('This is how I will sound.', null, patch.speech_rate);
    } catch {
      setError('Could not save that setting.');
    }
  }

  async function deleteAccount() {
    await api.deleteAccount();
    await signOut();
    router.replace('/login');
  }

  return (
    <Screen tabs>
      <BackButton />
      <Title>Edit profile</Title>
      <Card>
        <Body>Your name</Body>
        <TextInput
          value={name}
          onChangeText={setName}
          onBlur={saveName}
          onSubmitEditing={saveName}
          accessibilityLabel="Your name"
          style={{
            borderWidth: 2,
            borderColor: colors.black,
            borderRadius: radius,
            paddingHorizontal: 14,
            minHeight: 52,
            fontSize: 19,
            fontFamily: fonts.regular,
            color: colors.black,
            backgroundColor: colors.surface,
          }}
        />
      </Card>
      <Card>
        <Body>Text size</Body>
        <View style={{ gap: 10 }}>
          {TEXT_SIZES.map((s) => (
            <BigButton
              key={s.label}
              kind={Math.abs(textScale - s.value) < 0.01 ? 'primary' : 'secondary'}
              label={s.label}
              onPress={() => save({ text_scale: s.value })}
            />
          ))}
        </View>
      </Card>
      <Card>
        <Body>Anciana's speaking speed</Body>
        <View style={{ gap: 10 }}>
          {SPEEDS.map((s) => (
            <BigButton
              key={s.label}
              kind={Math.abs(speechRate - s.value) < 0.01 ? 'primary' : 'secondary'}
              label={s.label}
              onPress={() => save({ speech_rate: s.value })}
            />
          ))}
        </View>
      </Card>
      <ErrorText message={error} />
      <BigButton kind="secondary" label="Sign out" onPress={async () => { await signOut(); router.replace('/login'); }} />
      <Card>
        <Body soft>
          Signed in as {user?.email}. Your answers are stored securely in Canada and shared only with the people you
          have linked.
        </Body>
        {confirmDelete ? (
          <>
            <Body>This permanently deletes your account and all your progress. Are you sure?</Body>
            <BigButton kind="danger" label="Yes, delete everything" onPress={deleteAccount} />
            <BigButton kind="quiet" label="Keep my account" onPress={() => setConfirmDelete(false)} />
          </>
        ) : (
          <BigButton kind="quiet" label="Delete my account and data" onPress={() => setConfirmDelete(true)} />
        )}
      </Card>
    </Screen>
  );
}
