import {
  AudioFrame,
  AudioSource,
  AudioStream,
  LocalAudioTrack,
  Room,
  RoomEvent,
  TrackKind,
  TrackPublishOptions,
  TrackSource,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from "@livekit/rtc-node";
import { stt } from "../core/STT/index.js";
import { env } from "../lib/env.js";
import { hubToken, livekit } from "../lib/livekit.js";
import type { LiveCall } from "../calls/state.js";

// The hub joins each call's room as participant "hub" (browsers hide it in the UI).
// Browsers connect with autoSubscribe off, and the hub sets every subscription:
//   - video and screen share: everyone gets everyone's
//   - audio: only listeners with the same language as the speaker
//   - the hub's own "voice-<lang>" tracks: only listeners in that language
// It also listens to every mic itself and hands the audio to the STT.

export interface RoomAgentHooks {
  onParticipantConnected(participant: RemoteParticipant): void;
  onParticipantDisconnected(participant: RemoteParticipant): void;
  onAudio(identity: string, pcm: Int16Array): void; // raw 16-bit mono audio @ stt.sampleRate
  onMicStopped(identity: string): void;
}

const isMic = (publication: { source?: TrackSource }) =>
  publication.source === TrackSource.SOURCE_MICROPHONE;

// 20 ms per frame pushed into a voice track.
const FRAME_MS = 20;

export class RoomAgent {
  private readonly room = new Room();
  /** Published voice tracks by language: the audio source and the track sid. */
  private readonly voices = new Map<string, { source: AudioSource; sid: string }>();

  constructor(
    private readonly call: LiveCall,
    private readonly hooks: RoomAgentHooks,
  ) {
    this.room
      .on(RoomEvent.ParticipantConnected, (p) => {
        hooks.onParticipantConnected(p);
        void this.reconcile(p.identity);
      })
      .on(RoomEvent.ParticipantDisconnected, (p) =>
        hooks.onParticipantDisconnected(p),
      )
      .on(RoomEvent.TrackPublished, (publication) => {
        if (isMic(publication)) publication.setSubscribed(true);
        void this.reconcileAll();
      })
      .on(RoomEvent.TrackSubscribed, (track, publication, p) => {
        if (isMic(publication))
          void this.readAudio(track, publication, p.identity);
      })
      .on(RoomEvent.TrackMuted, (publication, p) => {
        if (isMic(publication)) hooks.onMicStopped(p.identity);
      });
  }

  private async readAudio(
    track: RemoteTrack,
    publication: RemoteTrackPublication,
    identity: string,
  ) {
    const frames = new AudioStream(track, {
      sampleRate: stt.sampleRate,
      numChannels: 1,
    });
    try {
      for await (const frame of frames) {
        if (!publication.muted) this.hooks.onAudio(identity, frame.data);
      }
    } finally {
      this.hooks.onMicStopped(identity);
    }
  }

  /** Publishes the hub's voice track for `language` (idempotent). */
  async publishVoice(language: string, sampleRate: number) {
    const existing = this.voices.get(language);
    if (existing) return existing.source;
    const source = new AudioSource(sampleRate, 1, 10_000); // up to 10 s queued
    const track = LocalAudioTrack.createAudioTrack(`voice-${language}`, source);
    const publication = await this.room.localParticipant!.publishTrack(
      track,
      new TrackPublishOptions({ source: TrackSource.SOURCE_MICROPHONE }),
    );
    this.voices.set(language, { source, sid: publication.sid! });
    await this.reconcileAll(); // subscribe that language's listeners
    return source;
  }

  /** Plays mono 16-bit PCM on a published voice track, in real time. */
  async play(source: AudioSource, pcm: Int16Array) {
    const step = (source.sampleRate * FRAME_MS) / 1000;
    for (let i = 0; i < pcm.length; i += step) {
      // slice, not subarray: AudioFrame hands LiveKit its whole underlying buffer.
      const data = pcm.slice(i, i + step);
      await source.captureFrame(new AudioFrame(data, source.sampleRate, 1, data.length));
    }
  }

  async unpublishVoice(language: string) {
    const voice = this.voices.get(language);
    if (!voice) return;
    this.voices.delete(language);
    await this.room.localParticipant?.unpublishTrack(voice.sid).catch(() => {});
    await voice.source.close().catch(() => {});
  }

  async send(topic: string, message: unknown, identities: string[]) {
    await this.room.localParticipant?.publishData(
      new TextEncoder().encode(JSON.stringify(message)),
      {
        reliable: true,
        topic,
        destination_identities: identities,
      },
    );
  }

  async connect() {
    await this.room.connect(
      env.livekitUrl,
      await hubToken(this.call.livekitRoom),
      {
        autoSubscribe: false,
        dynacast: false, // required by rtc-node types
      },
    );
    // Handle anyone already in the room (e.g. after a hub restart)
    for (const p of this.room.remoteParticipants.values()) {
      this.hooks.onParticipantConnected(p);
      for (const publication of p.trackPublications.values())
        if (isMic(publication)) publication.setSubscribed(true);
    }
    await this.reconcileAll();
  }

  get connected() {
    return this.room.isConnected;
  }

  close() {
    return this.room.disconnect().catch(() => {});
  }

  async reconcileAll() {
    await Promise.all(
      [...this.room.remoteParticipants.keys()].map((identity) =>
        this.reconcile(identity),
      ),
    );
  }

  // Update what `listener` is subscribed to based on language match
  private async reconcile(listener: string) {
    const language = this.call.participants.get(listener)?.language;
    const on: string[] = [];
    const off: string[] = [];
    for (const speaker of this.room.remoteParticipants.values()) {
      if (speaker.identity === listener) continue;
      const sameLanguage =
        language === this.call.participants.get(speaker.identity)?.language;
      for (const track of speaker.trackPublications.values()) {
        if (!track.sid) continue;
        (track.kind !== TrackKind.KIND_AUDIO || sameLanguage ? on : off).push(
          track.sid,
        );
      }
    }
    // The hub's voice tracks: only the one in the listener's language.
    for (const [voiceLanguage, { sid }] of this.voices)
      (voiceLanguage === language ? on : off).push(sid);
    const room = this.call.livekitRoom;
    try {
      if (on.length)
        await livekit.room.updateSubscriptions(room, listener, on, true);
      if (off.length)
        await livekit.room.updateSubscriptions(room, listener, off, false);
    } catch (error) {
      // The listener may have just left.
      console.warn(
        `[${room}] updateSubscriptions(${listener}) failed:`,
        (error as Error).message,
      );
    }
  }
}
