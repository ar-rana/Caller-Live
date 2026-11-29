// TTS provider interface. Swap the export at the bottom to change providers.

export type TtsFailure = "credits" | "auth" | "rate_limit" | "unavailable";

// Fatal provider error (safe to show to users; stream is dead)
export class TtsError extends Error {
  constructor(
    readonly reason: TtsFailure,
    message: string,
  ) {
    super(message);
  }
}

export interface TtsHandlers {
  onAudio(pcm: Int16Array): void; // raw 16-bit mono audio @ sampleRate
  onDone?(): void;
  onError(error: Error): void; // TtsError -> show users; else log
}

export interface TtsStream {
  sendText(text: string): void;
  flush(): void;
  close(): void;
}

export interface TextToSpeech {
  readonly sampleRate: number; // Hz
  supports(language: string): boolean;
  open(language: string, handlers: TtsHandlers): TtsStream;
}

export { sarvamTts as tts } from "./sarvam.js";
