// Single STT interface. Swap the export at the bottom to change providers.

export interface SttFinal {
  text: string;
  language?: string; // detected registry code, if the provider returns one
}

export type SttFailure = "credits" | "auth" | "rate_limit" | "unavailable";

// Fatal provider error (message is safe to show users; stream is dead)
export class SttError extends Error {
  constructor(
    readonly reason: SttFailure,
    message: string,
  ) {
    super(message);
  }
}

export interface SttHandlers {
  onFinal(final: SttFinal): void;
  // SttError -> show to users; anything else -> log only
  onError(error: Error): void;
}

export interface SttStream {
  // Raw 16-bit mono audio at `sampleRate`, only while unmuted
  sendAudio(pcm: Int16Array): void;
  close(): void;
}

export interface SpeechToText {
  readonly sampleRate: number; // Hz
  open(handlers: SttHandlers, options?: { keyterms?: string[] }): SttStream;
}

export { sarvamStt as stt } from "./sarvam.js";
