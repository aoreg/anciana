import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { api, ApiError } from '@/api/client';
import type { AnswerResponse, Summary, Turn, TurnResult } from '@/api/types';
import { BackButton, BigButton, Body, Card, Chip, ErrorText, Pill, Screen, Title, useType } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { colors, DOMAIN_COLORS, fonts, radius } from '@/lib/theme';
import { speak, stopSpeaking } from '@/lib/voice';

type Phase = 'starting' | 'speaking' | 'listening' | 'recording' | 'thinking' | 'done' | 'safety' | 'error';

const FEEDBACK: Record<string, { icon: string; text: string; color: string }> = {
  correct: { icon: '✓', text: 'Well done', color: colors.good },
  partial: { icon: '↗', text: 'Nearly there', color: colors.warn },
  incorrect: { icon: '•', text: "Let's keep going", color: colors.inkSoft },
};

function label(result: TurnResult) {
  return result.accuracy >= 0.8 ? 'correct' : result.accuracy >= 0.5 ? 'partial' : 'incorrect';
}

export default function SessionScreen() {
  const { speechRate } = useAuth();
  const t = useType();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [phase, setPhase] = useState<Phase>('starting');
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [lastResult, setLastResult] = useState<TurnResult | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [safetyText, setSafetyText] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [serverSpeech, setServerSpeech] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);

  const readyAt = useRef<number | null>(null);
  const firstActionAt = useRef<number | null>(null);
  const mounted = useRef(true);

  const markAction = () => {
    if (firstActionAt.current == null) firstActionAt.current = Date.now();
  };
  const latencyMs = () =>
    readyAt.current != null && firstActionAt.current != null ? firstActionAt.current - readyAt.current : null;

  const present = useCallback(
    async (next: Turn) => {
      setTurn(next);
      setTyped('');
      setSecondsLeft(null);
      readyAt.current = null;
      firstActionAt.current = null;
      setPhase('speaking');
      await speak(next.text, next.audio_b64, speechRate);
      if (!mounted.current) return;
      readyAt.current = Date.now();
      setPhase('listening');
      if (next.time_limit_s) setSecondsLeft(next.time_limit_s);
    },
    [speechRate],
  );

  const handleResponse = useCallback(
    async (res: AnswerResponse) => {
      if (res.result) setLastResult(res.result);
      if (res.safety) {
        setSafetyText(res.safety.text);
        setPhase('safety');
        await speak(res.safety.text, res.safety.audio_b64, speechRate);
        return;
      }
      if (res.done && res.summary) {
        setSummary(res.summary);
        setPhase('done');
        await speak(res.summary.text, res.summary.audio_b64, speechRate);
        return;
      }
      if (res.next) await present(res.next);
    },
    [present, speechRate],
  );

  useEffect(() => {
    mounted.current = true;
    (async () => {
      try {
        const health = await api.health();
        setServerSpeech(health.speech !== 'mock');
        const started = await api.startSession();
        setSessionId(started.session_id);
        await present(started.turn);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Could not start the session.');
        setPhase('error');
      }
    })();
    return () => {
      mounted.current = false;
      stopSpeaking();
    };
  }, [present]);

  async function submitText(text: string) {
    if (!sessionId || !text.trim()) return;
    markAction();
    setPhase('thinking');
    setError(null);
    try {
      await handleResponse(await api.answer(sessionId, text.trim(), latencyMs()));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'That did not go through. Please try again.');
      setPhase('listening');
    }
  }

  async function startRecording() {
    markAction();
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError('Anciana needs the microphone to hear your answers. You can type instead.');
      return;
    }
    await stopSpeaking();
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setPhase('recording');
  }

  const stopRecording = useCallback(async () => {
    if (!sessionId) return;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    const uri = recorder.uri;
    setPhase('thinking');
    if (!uri) {
      setError("I didn't catch that. Please try again.");
      setPhase('listening');
      return;
    }
    try {
      await handleResponse(await api.answerAudio(sessionId, uri, latencyMs()));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'That did not go through. Please try again.');
      setPhase('listening');
    }
  }, [handleResponse, recorder, sessionId]);

  // Countdown for timed exercises (the word game); stops recording when time is up.
  useEffect(() => {
    if (secondsLeft == null || (phase !== 'listening' && phase !== 'recording')) return;
    if (secondsLeft <= 0) {
      if (phase === 'recording') stopRecording();
      return;
    }
    const id = setTimeout(() => setSecondsLeft((s) => (s == null ? s : s - 1)), 1000);
    return () => clearTimeout(id);
  }, [secondsLeft, phase, stopRecording]);

  async function takeBreak() {
    await stopSpeaking();
    setPaused(true);
  }

  async function carryOn() {
    setPaused(false);
    if (turn) await present(turn);
  }

  async function finishEarly() {
    await stopSpeaking();
    if (sessionId && phase !== 'done') await api.endSession(sessionId).catch(() => undefined);
    router.back();
  }

  const accent = turn ? (DOMAIN_COLORS[turn.domain] ?? colors.primary) : colors.primary;

  if (phase === 'safety') {
    return (
      <Screen>
        <Card style={{ borderColor: colors.danger, borderWidth: 2 }}>
          <Title>Let's pause here</Title>
          <Body>{safetyText}</Body>
        </Card>
        <BigButton kind="danger" icon="📞" label="Call 911" onPress={() => Linking.openURL('tel:911')} />
        <BigButton kind="secondary" icon="💬" label="Call or text 988" onPress={() => Linking.openURL('tel:988')} />
        <BigButton kind="quiet" label="Back to home" onPress={() => router.replace('/home')} />
      </Screen>
    );
  }

  if (phase === 'done' && summary) {
    return (
      <Screen>
        <Title>Session complete</Title>
        <Card>
          <Body>{summary.text}</Body>
        </Card>
        {summary.domains.map((d) => (
          <Card key={d.domain} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={[styles.dot, { backgroundColor: DOMAIN_COLORS[d.domain] }]} />
            <Text style={{ flex: 1, fontSize: t.body, fontFamily: fonts.medium, color: colors.ink }}>{d.label}</Text>
            <Text style={{ fontSize: t.small, fontFamily: fonts.regular, color: colors.inkSoft }}>
              {d.level_end > d.level_start ? 'Moved up a level ⬆' : d.accuracy >= 0.8 ? 'Strong work' : 'Good practice'}
            </Text>
          </Card>
        ))}
        <BigButton label="See my progress" onPress={() => router.replace('/progress')} />
        <BigButton kind="secondary" label="Back to home" onPress={() => router.replace('/home')} />
      </Screen>
    );
  }

  const canAnswer = phase === 'listening' || phase === 'recording';

  if (paused) {
    return (
      <Screen>
        <Title>Taking a break</Title>
        <Card>
          <Body>Rest as long as you like. Have a sip of water, stretch, and come back when you are ready.</Body>
          <Body soft>Your place is saved{turn && turn.index > 0 ? ` at exercise ${turn.index} of ${turn.total}` : ''}.</Body>
        </Card>
        <BigButton icon="▶" label="Carry on" onPress={carryOn} />
        <BigButton kind="quiet" label="Finish for today" onPress={finishEarly} />
      </Screen>
    );
  }

  const listening = phase === 'recording';
  const statusText =
    phase === 'starting'
      ? 'Getting your session ready…'
      : phase === 'speaking'
        ? 'Anciana is speaking…'
        : phase === 'listening'
          ? serverSpeech
            ? 'Your turn. Tap to answer.'
            : 'Your turn. Type your answer below.'
          : phase === 'recording'
            ? 'Listening… tap again when you finish'
            : phase === 'thinking'
              ? 'One moment…'
              : '';

  return (
    <Screen>
      <BackButton label="Finish for today" onPress={finishEarly} />
      <Pill label="Session In Progress" />
      <View style={styles.header}>
        <Text style={{ fontSize: t.small, fontFamily: fonts.black, color: accent }}>
          {turn ? `${turn.domain_label}${turn.phase === 'setup' ? ' · remember these' : ''}` : ' '}
        </Text>
        <Text style={{ fontSize: t.small, fontFamily: fonts.regular, color: colors.inkSoft }}>
          {turn && turn.index > 0 ? `${turn.index} of ${turn.total}` : ''}
        </Text>
      </View>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${turn ? (Math.max(turn.index - 1, 0) / turn.total) * 100 : 0}%`, backgroundColor: colors.olive },
          ]}
        />
      </View>

      <Image
        source={require('../../../assets/design/coach.png')}
        style={[styles.coach, phase === 'speaking' && { opacity: 1 }, phase !== 'speaking' && { opacity: 0.92 }]}
        accessibilityLabel="Anciana"
      />

      {lastResult && phase !== 'starting' && (
        <View
          accessibilityLiveRegion="polite"
          style={[styles.feedback, { borderColor: FEEDBACK[label(lastResult)].color }]}
        >
          <Text style={{ fontSize: t.small, fontFamily: fonts.black, color: FEEDBACK[label(lastResult)].color }}>
            {FEEDBACK[label(lastResult)].icon} {FEEDBACK[label(lastResult)].text}
          </Text>
        </View>
      )}

      <Card>
        <Text
          accessibilityLiveRegion="polite"
          style={{ fontSize: t.title * 0.9, lineHeight: t.title * 1.3, fontFamily: fonts.medium, color: colors.ink }}
        >
          {phase === 'starting' ? 'Getting your session ready…' : (turn?.display_text ?? turn?.text)}
        </Text>
        {turn && (
          <BigButton
            kind="quiet"
            icon="🔁"
            label="Say that again"
            disabled={phase === 'thinking' || phase === 'recording'}
            onPress={() => turn && speak(turn.text, turn.audio_b64, speechRate)}
          />
        )}
      </Card>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={listening ? "I'm done answering" : 'Tap to answer'}
        accessibilityState={{ disabled: !serverSpeech || !canAnswer }}
        disabled={!serverSpeech || !canAnswer}
        onPress={listening ? stopRecording : startRecording}
        style={({ pressed }) => [styles.wave, { opacity: !serverSpeech || !canAnswer ? 0.3 : pressed ? 0.6 : 1 }]}
      >
        <Image
          source={require('../../../assets/design/waveform.png')}
          style={[styles.waveImg, listening && { tintColor: colors.accent }]}
        />
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={{ fontSize: t.body, fontFamily: fonts.regular, color: colors.inkSoft, textAlign: 'center' }}>
        {statusText}
        {secondsLeft != null && canAnswer ? `  ·  ${secondsLeft}s left` : ''}
      </Text>

      <Card style={{ backgroundColor: colors.tile }}>
        <Body soft>{serverSpeech ? 'Or type your answer:' : 'Type your answer:'}</Body>
        <TextInput
          style={[styles.input, { fontSize: t.body }]}
          value={typed}
          onChangeText={(v) => {
            markAction();
            setTyped(v);
          }}
          editable={canAnswer}
          placeholder="Your answer"
          placeholderTextColor={colors.inkSoft}
          accessibilityLabel="Your answer"
          onSubmitEditing={() => submitText(typed)}
          returnKeyType="send"
        />
        <BigButton label="Send" onPress={() => submitText(typed)} disabled={!canAnswer || !typed.trim()} />
        {turn && turn.hints.length > 0 && canAnswer && (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: t.tiny, fontFamily: fonts.medium, color: colors.inkSoft }}>Demo answers:</Text>
            <View style={styles.chips}>
              {turn.hints.map((h) => (
                <Chip key={h} label={h} onPress={() => submitText(h)} />
              ))}
            </View>
          </View>
        )}
        <ErrorText message={error} />
      </Card>

      {phase === 'error' ? (
        <BigButton kind="secondary" label="Back to home" onPress={() => router.replace('/home')} />
      ) : (
        <>
          <BigButton
            kind="secondary"
            icon="☕"
            label="Take a break"
            disabled={phase === 'recording' || phase === 'thinking' || phase === 'starting'}
            onPress={takeBreak}
          />
          <BigButton kind="quiet" label="Finish for today" onPress={finishEarly} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between' },
  coach: { width: 220, height: 220, alignSelf: 'center' },
  wave: { alignSelf: 'center', padding: 8 },
  waveImg: { width: 137, height: 80 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.chip, overflow: 'hidden' },
  fill: { height: 8 },
  feedback: { alignSelf: 'flex-start', borderWidth: 2, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 18,
    minHeight: 60,
    color: colors.ink,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dot: { width: 14, height: 14, borderRadius: 7 },
});
