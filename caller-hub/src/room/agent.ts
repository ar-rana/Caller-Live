import {
  AudioStream,
  Room,
  RoomEvent,
  TrackKind,
  TrackSource,
  type RemoteParticipant,
  type RemoteTrack,
  type RemoteTrackPublication,
} from "@livekit/rtc-node";
import { stt } from "../core/STT/index.js";
import { env } from "../lib/env.js";
import { hubToken, livekit } from "../lib/livekit.js";
import type { LiveCall } from "../calls/state.js";

// The hub joins each call's room as a hidden participant. Browsers connect
// with autoSubscribe off, and the hub sets every subscription:
//   - video and screen share: everyone gets everyone's
//   - audio: only listeners with the same language as the speaker
// It also listens to every mic itself and hands the audio to the STT.

export interface RoomAgentHooks {
  onParticipantConnected(participant: RemoteParticipant): void;
  onParticipantDisconnected(participant: RemoteParticipant): void;
  onAudio(identity: string, pcm: Int16Array): void; // raw 16-bit mono audio @ stt.sampleRate
  onMicStopped(identity: string): void;
}

const isMic = (publication: { source?: TrackSource }) =>
  publication.source === TrackSource.SOURCE_MICROPHONE;

export class RoomAgent {
  private readonly room = new Room();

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
