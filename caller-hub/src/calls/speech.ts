import { stt, SttError } from "../core/STT/index.js";
import { translator } from "../core/translate/index.js";
import { setRoomMetadata } from "../lib/livekit.js";
import * as repo from "./repo.js";
import { liveCalls, type LiveCall } from "./state.js";
import { closeVoices, speak } from "./voices.js";

// Speech pipeline (docs/sarvam-stt.md section 10): mic audio -> one STT stream
// per unmuted speaker -> each final goes to the transcript, one translation
// call, and each language's listeners only: as a subtitle, and spoken on that
// language's translated voice (voices.ts).

const FLUSH_MS = 5_000;

/** Subtitle data message (topic "subtitle"). Same shape in caller-live's subtitles.tsx. */
export interface Subtitle {
  id: string;
  speakerName: string;
  sourceLang: string;
  text: string;
}

/** Audio from the room agent; opens the speaker's stream on first use. */
export function onSpeakerAudio(
  call: LiveCall,
  identity: string,
  pcm: Int16Array,
) {
  if (call.sttIssue) return; // provider is down (e.g. no credits): stop sending
  let stream = call.streams.get(identity);
  if (!stream) {
    stream = stt.open({
      onFinal: ({ text }) => void onFinal(call, identity, text),
      onError: (error) => onSttError(call, error),
    });
    call.streams.set(identity, stream);
  }
  stream.sendAudio(pcm);
}

export function closeSpeaker(call: LiveCall, identity: string) {
  call.streams.get(identity)?.close();
  call.streams.delete(identity);
}

/** Call end: close every stream and write what's left of the transcript. */
export async function endSpeech(call: LiveCall) {
  for (const identity of [...call.streams.keys()]) closeSpeaker(call, identity);
  closeVoices(call);
  await flushTranscript(call);
}

async function onFinal(call: LiveCall, identity: string, text: string) {
  const speaker = call.participants.get(identity);
  if (!speaker || liveCalls.get(call.id) !== call) return;
  const source = speaker.language; // declared language, not the detected one

  const lines = call.transcriptLines.get(source) ?? [];
  lines.push(`[${clock(call)}] ${speaker.name}: ${text}`);
  call.transcriptLines.set(source, lines);

  // Listener identities by language. The speaker gets their own line too.
  const groups = new Map<string, string[]>();
  for (const [id, p] of call.participants)
    groups.set(p.language, [...(groups.get(p.language) ?? []), id]);

  const id = `${identity}:${Date.now()}`;
  const send = (lang: string, value: string) =>
    call.agent?.send(
      "subtitle",
      {
        id,
        speakerName: speaker.name,
        sourceLang: source,
        text: value,
      } satisfies Subtitle,
      groups.get(lang)!,
    );

  // Same-language listeners don't wait for the translation.
  if (groups.has(source)) void send(source, text);
  const targets = [...groups.keys()].filter((lang) => lang !== source);
  if (!targets.length) return;
  try {
    const translations = await translator.translate(text, targets);
    for (const lang of targets) {
      if (!translations[lang]) continue;
      void send(lang, translations[lang]);
      speak(call, lang, translations[lang]);
    }
  } catch (error) {
    console.error(
      `[call ${call.id}] translation failed:`,
      (error as Error).message,
    );
  }
}

function onSttError(call: LiveCall, error: Error) {
  if (!(error instanceof SttError))
    return console.warn(`[call ${call.id}] stt:`, error.message);
  if (call.sttIssue) return;
  call.sttIssue = error.message;
  for (const identity of [...call.streams.keys()]) closeSpeaker(call, identity);
  void setRoomMetadata(call); // every browser shows the banner
}

/** "mm:ss" since the host pressed Start (00:00 before that). */
function clock(call: LiveCall) {
  const seconds = Math.max(
    0,
    Math.floor((Date.now() - (call.startedAt?.getTime() ?? Date.now())) / 1000),
  );
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

async function flushTranscript(call: LiveCall) {
  const pending = call.transcriptLines;
  call.transcriptLines = new Map();
  for (const [lang, lines] of pending)
    await repo.appendTranscript(call.id, lang, lines.join("\n"));
}

// One timer for all calls.
setInterval(() => {
  for (const call of liveCalls.values())
    flushTranscript(call).catch((error) =>
      console.error(`[call ${call.id}] transcript flush failed:`, error),
    );
}, FLUSH_MS).unref();
