import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { api, ApiError } from '@/api/client';
import { BigButton, Body, Card, ErrorText, Screen, Title, useType } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, radius } from '@/lib/theme';

const DEMO_ACCOUNTS = [
  { email: 'eleanor@demo.anciana.app', label: 'Eleanor (participant)' },
  { email: 'maria@demo.anciana.app', label: 'Maria (caregiver)' },
  { email: 'dr.shah@demo.anciana.app', label: 'Dr. Shah (provider)' },
];

export default function Login() {
  const { signIn } = useAuth();
  const t = useType();
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(emailArg = email, pinArg = pin) {
    setBusy(true);
    setError(null);
    try {
      const res =
        mode === 'signin'
          ? await api.login(emailArg.trim(), pinArg)
          : await api.register({ email: emailArg.trim(), pin: pinArg, name: name.trim(), consent });
      await signIn(res.token, res.user);
      router.replace('/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const input = [styles.input, { fontSize: t.body }];

  return (
    <Screen>
      <View style={{ gap: 6, marginTop: 24 }}>
        <Text style={{ fontSize: t.hero, fontWeight: '800', color: colors.primary }}>Anciana</Text>
        <Body soft>Your daily companion for a sharp, active mind.</Body>
      </View>

      <Card>
        <Title>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</Title>
        {mode === 'register' && (
          <TextInput
            style={input}
            placeholder="Your name"
            accessibilityLabel="Your name"
            value={name}
            onChangeText={setName}
            autoComplete="name"
          />
        )}
        <TextInput
          style={input}
          placeholder="Email"
          accessibilityLabel="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
        />
        <TextInput
          style={input}
          placeholder="4-digit PIN"
          accessibilityLabel="PIN"
          value={pin}
          onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          secureTextEntry
        />
        {mode === 'register' && (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: consent }}
            onPress={() => setConsent(!consent)}
            style={styles.consent}
          >
            <View style={[styles.box, consent && { backgroundColor: colors.primary }]}>
              {consent && <Text style={{ color: '#fff', fontWeight: '800' }}>✓</Text>}
            </View>
            <Text style={{ fontSize: t.small, color: colors.ink, flex: 1 }}>
              I agree that Anciana may record my spoken answers to measure my progress, and share my progress
              with the caregivers and care providers I choose. I can delete my data at any time.
            </Text>
          </Pressable>
        )}
        <ErrorText message={error} />
        <BigButton
          label={mode === 'signin' ? 'Sign in' : 'Create account'}
          onPress={() => submit()}
          loading={busy}
          disabled={!email || pin.length < 4 || (mode === 'register' && (!name || !consent))}
        />
        <BigButton
          kind="quiet"
          label={mode === 'signin' ? 'New here? Create an account' : 'I already have an account'}
          onPress={() => {
            setMode(mode === 'signin' ? 'register' : 'signin');
            setError(null);
          }}
        />
      </Card>

      {mode === 'signin' && (
        <Card>
          <Body soft>Try the demo (PIN 1234):</Body>
          {DEMO_ACCOUNTS.map((a) => (
            <BigButton key={a.email} kind="secondary" label={a.label} onPress={() => submit(a.email, '1234')} />
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: colors.background,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 18,
    minHeight: 60,
    color: colors.ink,
  },
  consent: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  box: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
