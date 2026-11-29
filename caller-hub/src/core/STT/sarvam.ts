import { SarvamAIClient } from "sarvamai";
import { env } from "../../lib/env.js";
import { fromSttCode } from "../../languages.js";
import {
  SttError,
  type SpeechToText,
  type SttHandlers,
  type SttStream,
} from "./index.js";

// Sarvam Realtime Streaming, Saaras v4, transcribe, language auto-detect.
// The socket opens on first audio and closes after IDLE_CLOSE_MS without audio.

const SAMPLE_RATE = 16_000;
const CHUNK_SAMPLES = SAMPLE_RATE / 10; // send ~100 ms per message
const SILENCE_MS = 600; // pause that ends an utterance (Sarvam default 1000); tune in testing
const IDLE_CLOSE_MS = 15_000;
const MAX_PENDING_CHUNKS = 50; // ~5 s of audio kept while the socket connects
const END_GRACE_MS = 2_000; // time for the last final to arrive after "end"

type Socket = Awaited<
  ReturnType<SarvamAIClient["speechToTextRealtimeStreaming"]["connect"]>
>;

// check if the sarvam-credits are over
function classify(text: string): SttError | null {
  if (/\b429\b|rate.?limit/i.test(text))
    return new SttError(
      "rate_limit",
      "Sarvam rate limit reached - try again shortly",
    );
  if (/\b402\b|credit|quota|insufficient|balance/i.test(text))
    return new SttError(
      "credits",
      "Sarvam credits consumed - new credits required",
    );
  if (
    /\b40[13]\b|invalid_subscription_key|api.?key|unauthori[sz]ed|forbidden/i.test(
      text,
    )
  )
    return new SttError(
      "auth",
      "Sarvam API key rejected - check SARVAM_API_KEY",
    );
  return null;
}

const unavailable = (detail: string) =>
  new SttError("unavailable", `Sarvam speech-to-text unavailable (${detail})`);

const client = new SarvamAIClient({ apiSubscriptionKey: env.sarvamApiKey });

export const sarvamStt: SpeechToText = {
  sampleRate: SAMPLE_RATE,
  open: (handlers, options) =>
    new SarvamStream(handlers, options?.keyterms ?? []),
};

class SarvamStream implements SttStream {
  private socket: Socket | null = null;
  private connecting = false;
  private pending: string[] = []; // base64 chunks waiting for the socket to open
  private samples: Int16Array[] = []; // audio waiting to fill one chunk
  private sampleCount = 0;
  private idleTimer: NodeJS.Timeout | null = null;
  private closed = false;

  constructor(
    private readonly handlers: SttHandlers,
    private readonly keyterms: string[],
  ) {}

  sendAudio(pcm: Int16Array) {
    if (this.closed) return;
    this.samples.push(pcm);
    this.sampleCount += pcm.length;
    if (this.sampleCount >= CHUNK_SAMPLES) this.sendChunk();

    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.endSession(), IDLE_CLOSE_MS);
  }

  close() {
    this.closed = true;
    this.endSession();
  }

  /** Stops for good (no retries burning quota) and reports once. */
  private fail(error: SttError) {
    if (this.closed) return;
    this.close();
    this.handlers.onError(error);
  }

  private sendChunk() {
    const pcm = new Int16Array(this.sampleCount);
    let offset = 0;
    for (const part of this.samples) {
      pcm.set(part, offset);
      offset += part.length;
    }
    this.samples = [];
    this.sampleCount = 0;
    const audio = Buffer.from(
      pcm.buffer,
      pcm.byteOffset,
      pcm.byteLength,
    ).toString("base64");

    if (this.socket?.readyState === 1 /* OPEN */) {
      this.socket.sendRealtimeAudioInput({ event: "audio_input", audio });
      return;
    }
    this.pending.push(audio);
    if (this.pending.length > MAX_PENDING_CHUNKS) this.pending.shift();
    if (!this.socket && !this.connecting) void this.connect();
  }

  private async connect() {
    this.connecting = true;
    let socket: Socket;
    try {
      socket = await client.speechToTextRealtimeStreaming.connect({
        "Api-Subscription-Key": env.sarvamApiKey,
        model: "saaras:v4",
        mode: "transcribe",
        language_code: "auto",
        stream_type: "balanced",
        encoding: "linear16",
        sample_rate: String(SAMPLE_RATE),
        silence_duration_ms: String(SILENCE_MS),
        keyterms: this.keyterms.length
          ? JSON.stringify(this.keyterms.slice(0, 50))
          : undefined,
        reconnectAttempts: 3,
      });
    } catch (error) {
      this.connecting = false;
      this.pending = [];
      const known = classify((error as Error).message);
      if (known) this.fail(known);
      else this.handlers.onError(error as Error);
      return;
    }
    this.connecting = false;
    if (this.closed) {
      socket.close();
      return;
    }
    this.socket = socket;

    socket.on("message", (message) => {
      if (message.event === "transcript.final") {
        const text = message.text.trim();
        if (text)
          this.handlers.onFinal({
            text,
            language: message.language && fromSttCode(message.language)?.code,
          });
      } else if (message.event === "error") {
        const text = `${message.status_code ?? ""} ${message.code}: ${message.message}`;
        if (message.is_fatal)
          this.fail(classify(text) ?? unavailable(message.code));
        else this.handlers.onError(new Error(`Sarvam ${text}`));
      }
    });
    // Handshake rejections arrive here, e.g. "Unexpected server response: 402".
    socket.on("error", (event) => {
      const known = classify(event.message);
      if (known) this.fail(known);
      else this.handlers.onError(new Error(`Sarvam socket: ${event.message}`));
    });
    socket.on("close", (event) => {
      if (event.code === 1003)
        this.fail(
          classify(event.reason) ??
            unavailable(event.reason || "account limit"),
        );
    });
    socket.on("open", () => {
      // Also fires after an automatic reconnect.
      for (const audio of this.pending)
        socket.sendRealtimeAudioInput({ event: "audio_input", audio });
      this.pending = [];
    });
  }

  /** Ends the Sarvam session: flush the last utterance, then close the socket. */
  private endSession() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    if (this.sampleCount && this.socket?.readyState === 1) this.sendChunk();
    this.samples = [];
    this.sampleCount = 0;
    this.pending = [];

    const socket = this.socket;
    this.socket = null; // the next sendAudio opens a fresh session
    if (!socket) return;
    if (socket.readyState === 1) socket.sendRealtimeEnd({ event: "end" });
    setTimeout(() => socket.close(), END_GRACE_MS);
  }
}
