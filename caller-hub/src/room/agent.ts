import { Room, RoomEvent, TrackKind, type RemoteParticipant } from "@livekit/rtc-node";
import { env } from "../lib/env.js";
import { hubToken, livekit } from "../lib/livekit.js";
import type { LiveCall } from "../calls/state.js";

// The hub joins each call's room as a hidden participant. Browsers connect
// with autoSubscribe off, and the hub sets every subscription:
//   - video and screen share: everyone gets everyone's
//   - audio: only listeners with the same language as the speaker

export interface RoomAgentHooks {
  onParticipantConnected(participant: RemoteParticipant): void;
  onParticipantDisconnected(participant: RemoteParticipant): void;
}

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
      .on(RoomEvent.ParticipantDisconnected, (p) => hooks.onParticipantDisconnected(p))
      // TODO(Day 2): also subscribe the hub itself to mic tracks for Sarvam.
      .on(RoomEvent.TrackPublished, () => void this.reconcileAll());
  }

  async connect() {
    await this.room.connect(env.livekitUrl, await hubToken(this.call.livekitRoom), {
      autoSubscribe: false,
      dynacast: false, // required by the rtc-node type
    });
    // People may already be in the room (after a hub restart).
    for (const p of this.room.remoteParticipants.values()) this.hooks.onParticipantConnected(p);
    await this.reconcileAll();
  }

  get connected() {
    return this.room.isConnected;
  }

  /** Sends a JSON message to everyone in the room. */
  async send(message: unknown) {
    await this.room.localParticipant?.publishData(new TextEncoder().encode(JSON.stringify(message)), {
      reliable: true,
    });
  }

  close() {
    return this.room.disconnect().catch(() => {});
  }

  /** Re-applies the rule for every listener (after a track or language change). */
  async reconcileAll() {
    await Promise.all([...this.room.remoteParticipants.keys()].map((identity) => this.reconcile(identity)));
  }

  /** Sets what `listener` receives from every other participant. */
  private async reconcile(listener: string) {
    const language = this.call.participants.get(listener)?.language;
    const on: string[] = [];
    const off: string[] = [];
    for (const speaker of this.room.remoteParticipants.values()) {
      if (speaker.identity === listener) continue;
      const sameLanguage = language === this.call.participants.get(speaker.identity)?.language;
      for (const track of speaker.trackPublications.values()) {
        if (!track.sid) continue;
        (track.kind !== TrackKind.KIND_AUDIO || sameLanguage ? on : off).push(track.sid);
      }
    }
    const room = this.call.livekitRoom;
    try {
      if (on.length) await livekit.room.updateSubscriptions(room, listener, on, true);
      if (off.length) await livekit.room.updateSubscriptions(room, listener, off, false);
    } catch (error) {
      // The listener may have just left.
      console.warn(`[${room}] updateSubscriptions(${listener}) failed:`, (error as Error).message);
    }
  }
}
