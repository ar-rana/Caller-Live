"use client";

import * as React from "react";
import { useDataChannel } from "@livekit/components-react";
import { getLanguage } from "@/lib/languages";

interface Subtitle {
  id: string;
  speakerName: string;
  sourceLang: string;
  text: string;
}

const MAX_LINES = 4;
const MAX_AGE_MS = 8_000; // read-aloud skips lines that waited longer than this

/** Latest subtitles in my language. Lines spoken in another language are also read aloud. */
export function Subtitles({ language }: { language: string | null }) {
  const [lines, setLines] = React.useState<Subtitle[]>([]);
  const readAloud = useReadAloud(language);

  useDataChannel("subtitle", (message) => {
    const subtitle = JSON.parse(
      new TextDecoder().decode(message.payload),
    ) as Subtitle;
    setLines((previous) => [...previous, subtitle].slice(-MAX_LINES));
    if (subtitle.sourceLang !== language) readAloud(subtitle.text);
  });

  if (!lines.length) return null;
  return (
    <div
      className="flex flex-col gap-1 rounded-xl border bg-muted/50 p-3 text-sm"
      aria-live="polite"
    >
      {lines.map((line) => (
        <p key={line.id}>
          <span className="font-medium">{line.speakerName}:</span> {line.text}
        </p>
      ))}
    </div>
  );
}

function useReadAloud(language: string | null) {
  const speechLang = language ? getLanguage(language)?.speechLang : undefined;
  React.useEffect(() => () => speechSynthesis.cancel(), []);
  return React.useMemo(() => createReader(speechLang), [speechLang]);
}

/** One line at a time (speechSynthesis can't mix), stale lines dropped, faster when behind. */
function createReader(speechLang: string | undefined) {
  const queue: { text: string; at: number }[] = [];
  let speaking = false;

  function next() {
    let item = queue.shift();
    while (item && Date.now() - item.at > MAX_AGE_MS) item = queue.shift();
    const voices = speechSynthesis.getVoices();
    const voice =
      voices.find((v) => v.lang === speechLang) ??
      voices.find((v) => v.lang.startsWith(speechLang?.split("-")[0] ?? "-"));
    speaking = !!(item && voice); // no voice for this language: subtitles only
    if (!item || !voice) return;
    const utterance = new SpeechSynthesisUtterance(item.text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = queue.length ? 1.2 : 1;
    utterance.onend = utterance.onerror = next;
    speechSynthesis.speak(utterance);
  }

  return (text: string) => {
    queue.push({ text, at: Date.now() });
    if (!speaking) next();
  };
}
