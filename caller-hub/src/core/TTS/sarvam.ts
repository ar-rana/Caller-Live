import type { SarvamAIClient } from "sarvamai";
import { env } from "../../lib/env.js";
import { sarvam, sarvamFailure } from "../../lib/sarvam-helper.js";
import {
  TtsError,
  type TextToSpeech,
  type TtsHandlers,
  type TtsStream,
} from "./index.js";

// Sarvam Bulbul streaming TTS over WebSocket. One socket per stream (language and
// voice are fixed per connection); it opens on the first text and stays open, so
// each later line only pays for synthesis. Audio comes back as raw 16-bit uncompressed audio.

const SAMPLE_RATE = 24_000; // Bulbul streaming supports 8000, 16000, 22050, 24000
const MAX_TEXT = 2_000; // Sarvam allows 2,500 chars per text message
const MAX_PENDING = 50; // messages kept while the socket connects

const MODEL = "bulbul:v4-flash";

// Registry code -> v4-flash persona (`voice_language_style`)
const VOICES: Record<string, string> = {
  "en-IN": "simran_en_customer",
  "hi-IN": "aparna_hi_customer",
  "bn-IN": "roopa_bn_conversational",
  "gu-IN": "bhavik_gu_conversation",
  "kn-IN": "chaitra_kn_conversation",
  "mr-IN": "ishita_mr_conversational",
  "pa-IN": "anand_pa_conversation",
  "ta-IN": "gokul_ta_narration",
  "te-IN": "kavitha_te_conversation",
  "ml-IN": "kavitha_te_conversation",
  "od-IN": "roopa_bn_conversational",
};

type Socket = Awaited<
  ReturnType<SarvamAIClient["textToSpeechStreaming"]["connect"]>
>;
type Message = { text: string } | "flush";

function classify(text: string): TtsError | null {
  const known = sarvamFailure(text);
  return known && new TtsError(known.reason, known.message);
}

export const sarvamTts: TextToSpeech = {
  sampleRate: SAMPLE_RATE,
  supports: (language) => language in VOICES,
  open: (language, handlers) => new SarvamTtsStream(language, handlers),
};

class SarvamTtsStream implements TtsStream {
  private socket: Socket | null = null;
  private connecting = false;
  private pending: Message[] = []; // sent once the socket is open
  private odd: Buffer | null = null; // a byte left over when a chunk splits a sample
  private closed = false;

  constructor(
    private readonly language: string,
    private readonly handlers: TtsHandlers,
  ) {}

  sendText(text: string) {
    // Split long text so each message stays under Sarvam's limit.
    for (let i = 0; i < text.length; i += MAX_TEXT)
      this.send({ text: text.slice(i, i + MAX_TEXT) });
  }

  flush() {
    this.send("flush");
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.pending = [];
    this.socket?.close();
    this.socket = null;
  }

  /** Stops for good (no retries burning credits) and reports once. */
  private fail(error: TtsError) {
    if (this.closed) return;
    this.close();
    this.handlers.onError(error);
  }

  private send(message: Message) {
    if (this.closed) return;
    if (this.socket?.readyState === 1 /* OPEN */)
      return this.write(this.socket, message);
    this.pending.push(message);
    if (this.pending.length > MAX_PENDING) this.pending.shift();
    if (!this.socket && !this.connecting) void this.connect();
  }

  private write(socket: Socket, message: Message) {
    if (message === "flush") socket.flush();
    else if (message.text.trim()) socket.convert(message.text);
  }

  private async connect() {
    if (!env.sarvamApiKey)
      return this.fail(new TtsError("auth", "Sarvam key not set"));
    const speaker = VOICES[this.language];
    if (!speaker)
      return this.fail(
        new TtsError("unavailable", `No Sarvam voice for ${this.language}`),
      );
    this.connecting = true;
    let socket: Socket;
    try {
      socket = await sarvam.textToSpeechStreaming.connect({
        "Api-Subscription-Key": env.sarvamApiKey,
        model: MODEL,
        send_completion_event: "true", // a "final" event after each flush
        reconnectAttempts: 3,
      });
    } catch (error) {
      this.connecting = false;
      const known = classify((error as Error).message);
      if (known) this.fail(known);
      else this.handlers.onError(error as Error);
      return;
    }
    this.connecting = false;
    if (this.closed) return socket.close();
    this.socket = socket;

    socket.on("open", () => {
      // Also fires after an automatic reconnect: the config has to be sent again.
      socket.configureConnection({
        language_code: this.language as never, // checked against VOICES above
        speaker: speaker as never, // v4 persona ids aren't in the SDK's speaker enum
        output_audio_codec: "linear16",
        speech_sample_rate: SAMPLE_RATE,
        enable_preprocessing: true, // numbers, dates and English words read naturally
      });
      for (const message of this.pending) this.write(socket, message);
      this.pending = [];
    });

    socket.on("message", (message) => {
      if (message.type === "audio")
        this.onAudio(Buffer.from(message.data.audio, "base64"));
      else if (message.type === "event" && message.data.event_type === "final")
        this.handlers.onDone?.();
      else if (message.type === "error") {
        const text = `${message.data.code ?? ""} ${message.data.message}`;
        const known = classify(text);
        if (known) this.fail(known);
        // 408: the socket idled out and closes; the next sendText reconnects.
        else this.handlers.onError(new Error(`Sarvam TTS ${text}`));
      }
    });

    socket.on("error", (event) => {
      const known = classify(event.message);
      if (known) this.fail(known);
      else
        this.handlers.onError(new Error(`Sarvam TTS socket: ${event.message}`));
    });

    socket.on("close", () => {
      // Server closed it (idle timeout or error): reconnect on the next text.
      if (this.socket === socket) this.socket = null;
    });
  }

  // Raw audio bytes -> Int16 samples, keeping any leftover odd byte for the next chunk.
  private onAudio(bytes: Buffer) {
    if (this.odd) bytes = Buffer.concat([this.odd, bytes]);
    const even = bytes.length - (bytes.length % 2);
    this.odd = even < bytes.length ? bytes.subarray(even) : null;
    if (!even) return;
    // Copy: the decoded Buffer may not be 2-byte aligned for an Int16Array view.
    const pcm = new Int16Array(even / 2);
    for (let i = 0; i < pcm.length; i++) pcm[i] = bytes.readInt16LE(i * 2);
    this.handlers.onAudio(pcm);
  }
}
