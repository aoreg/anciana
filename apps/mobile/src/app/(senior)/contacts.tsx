import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { api, ApiError } from '@/api/client';
import { BackButton, BigButton, Body, ErrorText, Screen, Title, useType } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, fonts, radius } from '@/lib/theme';

/** Set up contacts: who the Call, Email and Schedule tiles reach. */
export default function Contacts() {
  const { user, updateUser } = useAuth();
  const t = useType();
  const s = user?.settings ?? {};
  const [name, setName] = useState(s.contact_name ?? '');
  const [phone, setPhone] = useState(s.contact_phone ?? '');
  const [email, setEmail] = useState(s.contact_email ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      updateUser(
        await api.updateSettings({
          contact_name: name.trim(),
          contact_phone: phone.trim(),
          ...(email.trim() ? { contact_email: email.trim() } : {}),
        }),
      );
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? 'Please check the phone number and email address.' : 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const field = (label: string, value: string, onChange: (v: string) => void, extra: object) => (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: t.small, color: colors.black }}>{label}</Text>
      <TextInput style={[styles.input, { fontSize: t.body }]} value={value} onChangeText={onChange} accessibilityLabel={label} {...extra} />
    </View>
  );

  return (
    <Screen tabs>
      <BackButton />
      <Title>Set up contacts</Title>
      <Body soft>Your doctor, therapist or a family member. The Call, Email and Schedule buttons reach this person.</Body>
      {field('Name', name, setName, { autoComplete: 'name' })}
      {field('Phone number', phone, setPhone, { keyboardType: 'phone-pad', autoComplete: 'tel' })}
      {field('Email', email, setEmail, { keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email' })}
      <ErrorText message={error} />
      <BigButton label="Save" onPress={save} loading={busy} disabled={!name.trim() || (!phone.trim() && !email.trim())} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 2,
    borderColor: colors.black,
    borderRadius: radius,
    paddingHorizontal: 14,
    minHeight: 52,
    fontFamily: fonts.regular,
    color: colors.black,
  },
});
