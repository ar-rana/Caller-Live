import type { SttStream } from "../core/STT/index.js";
import type { RoomAgent } from "../room/agent.js";

// In-memory state of live calls. Rebuilt from Postgres + the LiveKit room
// after a hub restart (see service.loadLiveCall).

export type Role = "host" | "subhost" | "participant";

/** Someone connected to the LiveKit room. */
export interface Participant {
  sid: string;
  name: string;
  role: Role;
  /** Declared language: what they hear in and speak in. */
  language: string;
}

export interface LiveCall {
  id: string;
  title: string;
  joinCode: string;
  hostId: string;
  hostLanguage: string;
  livekitRoom: string;
  maxParticipants: number;
  allowParticipantUnmute: boolean;
  startedAt: Date | null;
  createdAt: Date;
  subHostIds: Set<string>;
  /** Connected participants, by LiveKit identity. */
  participants: Map<string, Participant>;
  /** Every identity that ever connected, for total_participants. */
  seenIdentities: Set<string>;
  /** Removed by a moderator: can't rejoin. Memory only (lost on hub restart). */
  removed: Set<string>;
  /** Languages flagged active in the DB. */
  activeLanguages: Set<string>;
  peakParticipants: number;
  agent: RoomAgent | null;
  /** One speech-to-text stream per speaker, by identity. */
  streams: Map<string, SttStream>;
  /** Transcript lines not yet written to the DB, by language. */
  transcriptLines: Map<string, string[]>;
  /** User-facing speech-to-text problem (e.g. Sarvam credits), shown as a banner. */
  sttIssue: string | null;
}

export const liveCalls = new Map<string, LiveCall>();

export function roleOf(call: LiveCall, userId: string | null): Role {
  if (userId && userId === call.hostId) return "host";
  if (userId && call.subHostIds.has(userId)) return "subhost";
  return "participant";
}
