// JSON metadata caller-hub sets on the LiveKit room and on each participant.
// Same shapes as caller-hub/src/lib/livekit.ts.

export type Role = "host" | "subhost" | "participant";

// caller-hub's own LiveKit participant.
export const isHub = (participant: { identity: string }) =>
  participant.identity === "hub";

export interface ParticipantMetadata {
  role: Role;
  language: string;
}

export interface RoomMetadata {
  startedAt: string | null;
  sttIssue: string | null;
  allowParticipantUnmute: boolean;
}

/** Parsed metadata; {} if missing or invalid. */
export function parseMetadata<T>(metadata: string | undefined): Partial<T> {
  try {
    return JSON.parse(metadata || "{}");
  } catch {
    return {};
  }
}
