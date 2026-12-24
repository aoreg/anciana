import { router } from 'expo-router';
import { useEffect } from 'react';
import { Text, View } from 'react-native';

import { BigButton, Body, Card, Screen, Title, useType } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { setItem } from '@/lib/storage';
import { colors } from '@/lib/theme';
import { speak, stopSpeaking } from '@/lib/voice';

export const WELCOMED_KEY = 'anciana.welcomed';

const STEPS = [
  { icon: '👂', title: 'Listen', text: 'I read each exercise out loud. Tap "Say that again" any time.' },
  { icon: '🗣', title: 'Answer', text: 'Speak or type your answer. There is no rush and no wrong way to try.' },
  { icon: '📈', title: 'Grow', text: 'Exercises get a little harder as you get stronger, and easier on tired days.' },
];

export default function Welcome() {
  const { user, speechRate } = useAuth();
  const t = useType();
  const first = user?.name.split(' ')[0] ?? '';

  useEffect(() => {
    speak(
      `Welcome to Anciana, ${first}. Each day we will do about fifteen minutes of friendly exercises for memory, ` +
        'attention, planning, words and pictures. I will read everything out loud, and you can answer by speaking or typing.',
      null,
      speechRate,
    );
    return () => {
      stopSpeaking();
    };
  }, [first, speechRate]);

  async function begin() {
    await setItem(WELCOMED_KEY, '1');
    router.replace('/home');
  }

  return (
    <Screen>
      <View style={{ gap: 6, marginTop: 12 }}>
        <Title>Welcome, {first}</Title>
        <Body soft>About 15 minutes a day of friendly exercises for your memory, attention, planning, words and pictures.</Body>
      </View>
      {STEPS.map((s, i) => (
        <Card key={s.title} style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <Text style={{ fontSize: t.hero }} accessibilityElementsHidden importantForAccessibility="no">
            {s.icon}
          </Text>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontSize: t.body, fontWeight: '700', color: colors.ink }}>
              {i + 1}. {s.title}
            </Text>
            <Body soft>{s.text}</Body>
          </View>
        </Card>
      ))}
      <Body soft>
        Anciana is for brain exercise, not medical care. If you ever feel unwell or have a fall, call 911.
      </Body>
      <BigButton icon="👍" label="Let's begin" onPress={begin} />
    </Screen>
  );
}
