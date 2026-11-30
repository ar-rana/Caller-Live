import { AccessToken, LiveKitAPI, TrackSource } from "livekit-server-sdk";
import { env } from "./env.js";
import type { Role } from "../calls/state.js";

// Placeholders when the keys aren't set: the SDK throws on empty values, and
// joinCall reports the missing keys before anything uses this.
export const livekit = new LiveKitAPI({
  host:
    env.livekitUrl.replace(/^ws/, "http") || "http://livekit-not-configured", // wss://x -> https://x
  apiKey: env.livekitApiKey || "not-configured",
  secret: env.livekitApiSecret || "not-configured",
});

/**
 * Set by the hub on each LiveKit participant. Browsers can't change it
 * (canUpdateOwnMetadata false), so the hub reads the language back from it
 * when a participant connects.
 */
export interface ParticipantMetadata {
  role: Role;
  language: string;
}

// Moderators can take away the mic only; camera and screen share stay.
const publishSources = (canSpeak: boolean) => [
  ...(canSpeak ? [TrackSource.MICROPHONE] : []),
  TrackSource.CAMERA,
  TrackSource.SCREEN_SHARE,
  TrackSource.SCREEN_SHARE_AUDIO,
];

/** Full permission set for updateParticipant (LiveKit replaces it as a whole). */
export const browserPermission = (canSpeak: boolean) => ({
  canSubscribe: true,
  canPublish: true,
  canPublishData: false,
  canPublishSources: publishSources(canSpeak),
  canUpdateMetadata: false,
});

/** Browser token. The browser connects with autoSubscribe off; the hub decides subscriptions. */
export function browserToken(o: {
  room: string;
  identity: string;
  name: string;
  metadata: ParticipantMetadata;
  canSpeak: boolean;
}) {
  const token = new AccessToken(env.livekitApiKey, env.livekitApiSecret, {
    identity: o.identity,
    name: o.name,
    metadata: JSON.stringify(o.metadata),
    ttl: "6h",
  });
  token.addGrant({
    room: o.room,
    roomJoin: true,
    canSubscribe: true,
    canPublish: true,
    canPublishSources: publishSources(o.canSpeak),
    canPublishData: false, // all data messages come from the hub
    canUpdateOwnMetadata: false,
  });
  return token.toJwt();
}

// The hub's LiveKit idenlist.
export const HUB_IDENTITY = "hub";

// The hub's own token. Not hidden: it publishes the translated voices, and
export function hubToken(room: string) {
  const token = new AccessToken(env.livekitApiKey, env.livekitApiSecret, {
    identity: HUB_IDENTITY,
    ttl: "12h",
  });
  token.addGrant({
    room,
    roomJoin: true,
    canSubscribe: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE], // the voice tracks
    canPublishData: true,
  });
  return token.toJwt();
}

/** Room metadata every browser reads (LiveKit sends it on join and on change). */
export function setRoomMetadata(call: {
  livekitRoom: string;
  startedAt: Date | null;
  sttIssue: string | null;
  allowParticipantUnmute: boolean;
}) {
  const metadata = {
    startedAt: call.startedAt?.toISOString() ?? null,
    sttIssue: call.sttIssue,
    allowParticipantUnmute: call.allowParticipantUnmute,
  };
  return livekit.room
    .updateRoomMetadata(call.livekitRoom, JSON.stringify(metadata))
    .catch(() => {}); // no room yet
}

// create room
export function ensureRoom(room: string, maxParticipants: number) {
  return livekit.room.createRoom({
    name: room,
    maxParticipants: maxParticipants + 1, // + the hub
    emptyTimeout: 5 * 60,
  });
}
