import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

// Anciana's voice. When the server returns neural-voice audio (Azure), play that; otherwise
// fall back to the device's built-in voice so the app works with no cloud speech at all.

let player: AudioPlayer | null = null;

export async function stopSpeaking() {
  await Speech.stop();
  if (player) {
    player.pause();
    player.remove();
    player = null;
  }
}

async function audioSource(b64: string): Promise<string> {
  if (Platform.OS === 'web') return `data:audio/mpeg;base64,${b64}`;
  const file = new File(Paths.cache, `anciana-${Date.now()}.mp3`);
  await file.write(b64, { encoding: 'base64' });
  return file.uri;
}

export async function speak(text: string, audioB64: string | null, rate = 0.9): Promise<void> {
  await stopSpeaking();
  if (audioB64) {
    try {
      const uri = await audioSource(audioB64);
      return await new Promise<void>((resolve) => {
        const p = createAudioPlayer({ uri });
        player = p;
        const sub = p.addListener('playbackStatusUpdate', (status) => {
          if (status.didJustFinish) {
            sub.remove();
            resolve();
          }
        });
        p.play();
      });
    } catch {
      // fall through to the device voice
    }
  }
  return new Promise<void>((resolve) => {
    Speech.speak(text, {
      language: 'en-CA',
      rate,
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: () => resolve(),
    });
  });
}
