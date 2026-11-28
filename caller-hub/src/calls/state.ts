import type { RoomAgent } from "../room/agent.js";

// In-memory state of live calls. Rebuilt from Postgres + the LiveKit room
// after a hub restart (see service.loadLiveCall).

export type Role = "host" | "subhost" | "participant";

/** Someone connected to the LiveKit room. */
export interface Participant {
  sid: string;
  role: Role;
  /** Declared language: what they hear in and speak in. */
  language: string;
}

export interface LiveCall {
  id: string;
  title: string;
  hostId: string;
  hostLanguage: string;
  livekitRoom: string;
  maxParticipants: number;
  allowParticipantUnmute: boolean;
  startedAt: Date | null;
  subHostIds: Set<string>;
  /** Connected participants, by LiveKit identity. */
  participants: Map<string, Participant>;
  /** Every identity that ever connected, for total_participants. */
  seenIdentities: Set<string>;
  /** Languages flagged active in the DB. */
  activeLanguages: Set<string>;
  peakParticipants: number;
  agent: RoomAgent | null;
}

export const liveCalls = new Map<string, LiveCall>();

export function roleOf(call: LiveCall, userId: string | null): Role {
  if (userId && userId === call.hostId) return "host";
  if (userId && call.subHostIds.has(userId)) return "subhost";
  return "participant";
}
