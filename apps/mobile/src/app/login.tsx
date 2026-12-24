import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { api, ApiError } from '@/api/client';
import type { Settings } from '@/api/types';
import { BackButton, BigButton, ErrorText, Screen, useType } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, fonts, radius } from '@/lib/theme';

// Welcome → Sign in, or Welcome → Register (email + PIN) → My Profile, as in the Figma flow.

type Step = 'welcome' | 'signin' | 'register' | 'profile';

const DEMO_ACCOUNTS = [
  { email: 'eleanor@demo.anciana.app', label: 'Eleanor (participant)' },
  { email: 'maria@demo.anciana.app', label: 'Maria (caregiver)' },
  { email: 'dr.shah@demo.anciana.app', label: 'Dr. Shah (provider)' },
];

export default function Login() {
  const { signIn } = useAuth();
  const t = useType();
  const [step, setStep] = useState<Step>('welcome');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [name, setName] = useState('');
  const [gender, setGender] = useState<Settings['gender']>();
  const [weight, setWeight] = useState('');
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lb'>('kg');
  const [height, setHeight] = useState('');
  const [heightUnit, setHeightUnit] = useState<'cm' | 'ft'>('cm');
  const [age, setAge] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = (next: Step) => {
    setError(null);
    setStep(next);
  };

  async function run(action: () => Promise<{ token: string; user: Parameters<typeof signIn>[1] }>) {
    setBusy(true);
    setError(null);
    try {
      const res = await action();
      await signIn(res.token, res.user);
      router.replace('/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const signInWith = (e = email, p = pin) => run(() => api.login(e.trim(), p));

  const register = () => {
    const years = Number(age);
    const settings: Settings = { weight_unit: weightUnit, height_unit: heightUnit };
    if (gender) settings.gender = gender;
    if (Number(weight) > 0) settings.weight = Number(weight);
    if (Number(height) > 0) settings.height = Number(height);
    return run(() =>
      api.register({
        email: email.trim(),
        pin,
        name: name.trim(),
        consent,
        birth_year: years > 0 && years < 120 ? new Date().getFullYear() - years : undefined,
        settings,
      }),
    );
  };

  if (step === 'welcome') {
    return (
      <Screen scroll={false}>
        <View style={styles.center}>
          <Text style={styles.hero} accessibilityRole="header">
            Anciana
          </Text>
          <Text style={[styles.tagline, { fontSize: t.small }]}>Daily brain exercise, by voice.</Text>
        </View>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <BigButton label="Register" onPress={() => go('register')} />
          </View>
          <View style={{ flex: 1 }}>
            <BigButton label="Sign in" onPress={() => go('signin')} />
          </View>
        </View>
      </Screen>
    );
  }

  if (step === 'profile') {
    return (
      <Screen>
        <BackButton onPress={() => go('register')} />
        <Text style={styles.heading} accessibilityRole="header">
          Register
        </Text>
        <Field label="Name">
          <TextInput style={[styles.box, { fontSize: t.body }]} value={name} onChangeText={setName} autoComplete="name" accessibilityLabel="Name" />
        </Field>
        <Field label="Biological Gender">
          <View style={styles.radios}>
            <Radio label="Female" on={gender === 'female'} onPress={() => setGender('female')} />
            <Radio label="Male" on={gender === 'male'} onPress={() => setGender('male')} />
          </View>
        </Field>
        <Field label="Weight">
          <View style={styles.unitRow}>
            <TextInput
              style={[styles.box, styles.short, { fontSize: t.body }]}
              value={weight}
              onChangeText={(v) => setWeight(v.replace(/[^\d.]/g, ''))}
              keyboardType="decimal-pad"
              accessibilityLabel="Weight"
            />
            <View style={{ gap: 8 }}>
              <Radio label="Kilogram" on={weightUnit === 'kg'} onPress={() => setWeightUnit('kg')} />
              <Radio label="Lbs" on={weightUnit === 'lb'} onPress={() => setWeightUnit('lb')} />
            </View>
          </View>
        </Field>
        <Field label="Height">
          <View style={styles.unitRow}>
            <TextInput
              style={[styles.box, styles.short, { fontSize: t.body }]}
              value={height}
              onChangeText={(v) => setHeight(v.replace(/[^\d.]/g, ''))}
              keyboardType="decimal-pad"
              accessibilityLabel="Height"
            />
            <View style={{ gap: 8 }}>
              <Radio label="Centimeters" on={heightUnit === 'cm'} onPress={() => setHeightUnit('cm')} />
              <Radio label="Feet" on={heightUnit === 'ft'} onPress={() => setHeightUnit('ft')} />
            </View>
          </View>
        </Field>
        <Field label="Age">
          <TextInput
            style={[styles.box, styles.short, { fontSize: t.body }]}
            value={age}
            onChangeText={(v) => setAge(v.replace(/\D/g, '').slice(0, 3))}
            keyboardType="number-pad"
            accessibilityLabel="Age"
          />
        </Field>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consent }}
          onPress={() => setConsent(!consent)}
          style={styles.consent}
        >
          <View style={[styles.check, consent && { backgroundColor: colors.primary }]}>
            {consent && <Text style={{ color: colors.primaryInk, fontFamily: fonts.black }}>✓</Text>}
          </View>
          <Text style={{ fontSize: t.tiny, fontFamily: fonts.regular, color: colors.ink, flex: 1, lineHeight: t.tiny * 1.4 }}>
            Anciana may record my spoken answers to measure my progress and share it with the caregivers and care
            providers I choose. I can delete my data at any time.
          </Text>
        </Pressable>
        <ErrorText message={error} />
        <View style={{ alignItems: 'flex-end' }}>
          <View style={{ minWidth: 140 }}>
            <BigButton label="Continue" onPress={register} loading={busy} disabled={!name.trim() || !consent} />
          </View>
        </View>
      </Screen>
    );
  }

  const registering = step === 'register';
  return (
    <Screen>
      <BackButton onPress={() => go('welcome')} />
      <Text style={styles.heading} accessibilityRole="header">
        {registering ? 'Register' : 'Sign in'}
      </Text>
      <View style={styles.underline}>
        <Image source={require('../../assets/design/icon-user.png')} style={styles.icon} />
        <TextInput
          style={[styles.lineInput, { fontSize: t.body }]}
          placeholder="Email"
          placeholderTextColor={colors.inkSoft}
          accessibilityLabel="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
        />
      </View>
      <View style={styles.underline}>
        <Image source={require('../../assets/design/icon-lock.png')} style={styles.icon} />
        <TextInput
          style={[styles.lineInput, { fontSize: t.body }]}
          placeholder={registering ? 'Choose a 4-digit PIN' : '4-digit PIN'}
          placeholderTextColor={colors.inkSoft}
          accessibilityLabel="PIN"
          value={pin}
          onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          secureTextEntry={!showPin}
          onSubmitEditing={() => !registering && signInWith()}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={showPin ? 'Hide PIN' : 'Show PIN'} hitSlop={12} onPress={() => setShowPin(!showPin)}>
          <Image source={require('../../assets/design/icon-eye.png')} style={[styles.icon, { opacity: showPin ? 1 : 0.6 }]} />
        </Pressable>
      </View>
      <ErrorText message={error} />
      <BigButton
        kind="action"
        label="Next"
        loading={busy}
        disabled={!email.trim() || pin.length < 4}
        onPress={() => (registering ? go('profile') : signInWith())}
      />

      {!registering && (
        <View style={{ gap: 10, marginTop: 24 }}>
          <Text style={{ fontSize: t.small, fontFamily: fonts.medium, color: colors.inkSoft }}>Try the demo (PIN 1234)</Text>
          {DEMO_ACCOUNTS.map((a) => (
            <BigButton key={a.email} kind="secondary" label={a.label} onPress={() => signInWith(a.email, '1234')} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  const t = useType();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontFamily: fonts.regular, fontSize: t.title * 0.9, color: colors.black }}>{label}</Text>
      {children}
    </View>
  );
}

function Radio({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const t = useType();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress} hitSlop={8} style={styles.radio}>
      <View style={[styles.dot, on && { backgroundColor: colors.black }]} />
      <Text style={{ fontFamily: fonts.regular, fontSize: t.small, color: colors.black }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  hero: { fontFamily: fonts.brand, fontSize: 64, color: colors.ink },
  tagline: { fontFamily: fonts.regular, color: colors.inkSoft },
  row: { flexDirection: 'row', gap: 16, marginBottom: 24 },
  heading: { fontFamily: fonts.brand, fontSize: 36, color: colors.black, marginBottom: 8 },
  underline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    borderBottomWidth: 3,
    borderBottomColor: colors.black,
    paddingVertical: 10,
    marginHorizontal: 18,
  },
  icon: { width: 25, height: 25 },
  lineInput: { flex: 1, minWidth: 0, fontFamily: fonts.regular, color: colors.black, minHeight: 36 },
  box: {
    borderWidth: 2,
    borderColor: colors.black,
    borderRadius: radius,
    paddingHorizontal: 14,
    minHeight: 48,
    fontFamily: fonts.regular,
    color: colors.black,
  },
  short: { width: 187 },
  radios: { flexDirection: 'row', gap: 28 },
  unitRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  radio: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  dot: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: colors.black },
  consent: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 4 },
  check: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
