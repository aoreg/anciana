import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionTile } from '@/components/ActionTile';
import { Body, Screen, Wordmark, useType } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, fonts } from '@/lib/theme';

/** You: profile summary and one-tap contact with the user's health support person. */
export default function You() {
  const { user } = useAuth();
  const t = useType();
  const [notice, setNotice] = useState<string | null>(null);
  const s = user?.settings ?? {};
  const who = s.contact_name || 'your health support';
  const joined = user?.joined ? new Date(`${user.joined}T12:00:00`).getFullYear() : null;

  const open = async (url: string | null, missing: string) => {
    if (!url) {
      setNotice(missing);
      return;
    }
    setNotice(null);
    try {
      await Linking.openURL(url);
    } catch {
      setNotice('This device could not open that. Please try again.');
    }
  };
  const mail = (subject: string) =>
    s.contact_email ? `mailto:${s.contact_email}?subject=${encodeURIComponent(subject)}` : null;

  return (
    <Screen tabs>
      <Wordmark />
      <View style={styles.profile}>
        <Image source={require('../../../assets/design/user-photo.png')} style={styles.photo} accessibilityIgnoresInvertColors />
        <View>
          <Text style={[styles.name, { fontSize: t.small }]}>{user?.name}</Text>
          {joined && <Text style={[styles.name, { fontSize: t.small }]}>Joined {joined}</Text>}
          <Pressable accessibilityRole="link" hitSlop={10} onPress={() => router.push('/settings')}>
            <Text style={[styles.edit, { fontSize: t.small }]}>Edit profile</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.tiles}>
        <ActionTile
          icon={require('../../../assets/design/contact-call.png')}
          label="Call"
          hint={`Phones ${who}`}
          onPress={() => open(s.contact_phone ? `tel:${s.contact_phone.replace(/[^\d+]/g, '')}` : null, 'Add a phone number under Set up contacts first.')}
        />
        <ActionTile
          icon={require('../../../assets/design/contact-email.png')}
          label="Email"
          hint={`Writes to ${who}`}
          onPress={() => open(mail('A note from Anciana'), 'Add an email address under Set up contacts first.')}
        />
        <ActionTile
          icon={require('../../../assets/design/contact-calendar.png')}
          label="Schedule appointment"
          hint={`Asks ${who} for an appointment`}
          onPress={() => open(mail('Appointment request'), 'Add an email address under Set up contacts first.')}
        />
        <ActionTile
          icon={require('../../../assets/design/contact-settings.png')}
          label="Set up contacts"
          onPress={() => router.push('/contacts')}
        />
      </View>
      {notice && <Body style={{ color: colors.accent, textAlign: 'center' }}>{notice}</Body>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: -6 },
  photo: { width: 91, height: 84, borderRadius: 42 },
  name: { fontFamily: fonts.black, color: colors.black },
  edit: { fontFamily: fonts.black, color: colors.olive, paddingVertical: 4 },
  tiles: { gap: 26, paddingHorizontal: 18, marginTop: 12 },
});
