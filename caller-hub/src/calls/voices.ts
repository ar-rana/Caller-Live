import { tts, type TtsStream } from "../core/TTS/index.js";
import type { LiveCall } from "./state.js";

// Translated voices: per call, one Sarvam TTS stream and one hub audio track
// ("voice-<lang>") per listener language. Each translated line is spoken on its
// language's track; same-language listeners hear the speaker's real voice instead.

interface Voice {
  stream: TtsStream;
  playing: Promise<void>; // audio chunks play in order
  started: boolean;
}

const voices = new WeakMap<LiveCall, Map<string, Voice>>();

/** Speaks a translated line to `language`'s listeners. */
export function speak(call: LiveCall, language: string, text: string) {
  const voice = voiceFor(call, language);
  if (!voice) return;
  voice.stream.sendText(text);
  voice.stream.flush();
}

// gets or creates the TTS stream and LiveKit audio track for a language in this call
function voiceFor(call: LiveCall, language: string) {
  let byLanguage = voices.get(call);
  if (!byLanguage) voices.set(call, (byLanguage = new Map()));
  const existing = byLanguage.get(language);
  if (existing) return existing;

  const agent = call.agent;
  if (!agent || !tts.supports(language)) return null;
  const source = agent.publishVoice(language, tts.sampleRate);
  source.then(
    () => console.log(`[call ${call.id}] voice ${language}: track published`),
    (error) =>
      console.warn(
        `[call ${call.id}] voice ${language} not published:`,
        error.message,
      ),
  );
  const voice: Voice = {
    playing: Promise.resolve(),
    started: false,
    stream: tts.open(language, {
      onAudio: (pcm) => {
        if (!voice.started) {
          voice.started = true;
          console.log(`[call ${call.id}] voice ${language}: speaking`);
        }
        voice.playing = voice.playing
          .then(async () => agent.play(await source, pcm))
          .catch((error) =>
            console.warn(
              `[call ${call.id}] voice ${language} play failed:`,
              error.message,
            ),
          );
      },
      // Subtitles keep working whatever happens to the voice.
      onError: (error) =>
        console.warn(`[call ${call.id}] voice ${language}:`, error.message),
    }),
  };
  byLanguage.set(language, voice);
  return voice;
}

/** Closes voices whose language nobody listens in now (all of them without `keep`). */
export function closeVoices(
  call: LiveCall,
  keep: ReadonlySet<string> = new Set(),
) {
  const byLanguage = voices.get(call);
  if (!byLanguage) return;
  for (const [language, voice] of byLanguage) {
    if (keep.has(language)) continue;
    byLanguage.delete(language);
    voice.stream.close();
    void call.agent?.unpublishVoice(language);
  }
}
