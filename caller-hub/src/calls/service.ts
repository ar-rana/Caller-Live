import { randomInt, randomUUID } from "node:crypto";
import type { RemoteParticipant } from "@livekit/rtc-node";
import type * as z from "zod";
import { env } from "../lib/env.js";
import { HttpError } from "../lib/http.js";
import {
  browserToken,
  ensureRoom,
  livekit,
  setRoomMetadata,
  type ParticipantMetadata,
} from "../lib/livekit.js";
import type { JoinCallReq, NewCallReq } from "../lib/Schemas.js";
import { signParticipantToken, verifyParticipantToken } from "../lib/tokens.js";
import { initialCallLanguages } from "../languages.js";
import { RoomAgent } from "../room/agent.js";
import * as repo from "./repo.js";
import { closeSpeaker, endSpeech, onSpeakerAudio } from "./speech.js";
import { closeVoices } from "./voices.js";
import { liveCalls, roleOf, type LiveCall } from "./state.js";

// Permission checks use the user id Next verified plus the database, never
// anything the browser says about itself.

type Caller = { userId: string | null; participantToken: string | null };

/** The live call from memory, or rebuilt from Postgres (e.g. after a hub restart). */
export async function loadLiveCall(callId: string): Promise<LiveCall> {
  const cached = liveCalls.get(callId);
  if (cached) return cached;

  const row = await repo.findCall(callId);
  if (!row)
    throw new HttpError(404, "call_not_found", "This call doesn't exist.");
  if (row.status !== "live")
    throw new HttpError(410, "call_ended", "This call has ended.");

  const call: LiveCall = {
    id: row.id,
    title: row.title,
    joinCode: row.join_code,
    hostId: row.host_id,
    hostLanguage: row.host_language,
    livekitRoom: row.livekit_room,
    maxParticipants: row.max_participants,
    allowParticipantUnmute: row.allow_participant_unmute,
    startedAt: row.started_at,
    createdAt: row.created_at,
    subHostIds: new Set(await repo.findSubHostIds(callId)),
    participants: new Map(),
    seenIdentities: new Set(),
    removed: new Set(),
    activeLanguages: new Set([row.host_language]),
    peakParticipants: 0,
    agent: null,
    streams: new Map(),
    transcriptLines: new Map(),
    sttIssue: null,
  };
  liveCalls.set(callId, call);
  return call;
}

// Makes sure the LiveKit room exists and the hub is in it.
// Returns the existing room if it is already open
async function ensureAgent(call: LiveCall) {
  if (call.agent?.connected) return;
  await ensureRoom(call.livekitRoom, call.maxParticipants);
  const agent = new RoomAgent(call, {
    onParticipantConnected: (p) => onConnected(call, p),
    onParticipantDisconnected: (p) => onDisconnected(call, p),
    onAudio: (identity, pcm) => onSpeakerAudio(call, identity, pcm),
    onMicStopped: (identity) => closeSpeaker(call, identity),
  });
  await agent.connect();
  call.agent = agent;
}

// --- Room events -------------------------------------------------------------

function onConnected(call: LiveCall, p: RemoteParticipant) {
  clearTimeout(emptyTimers.get(call.id)); // someone is back: stay in the room
  emptyTimers.delete(call.id);
  // A removed person reusing their old LiveKit token.
  if (call.removed.has(p.identity))
    return void livekit.room
      .removeParticipant(call.livekitRoom, p.identity)
      .catch(() => {});
  // Language comes from the metadata the hub put in the token (or set later
  // with updateParticipant); browsers can't change it. Role from the DB.
  let metadata: Partial<ParticipantMetadata> = {};
  try {
    metadata = JSON.parse(p.metadata || "{}");
  } catch {}
  const userId = p.identity.startsWith("u:") ? p.identity.slice(2) : null;
  call.participants.set(p.identity, {
    sid: p.sid ?? "",
    name: p.name || "Guest",
    role: roleOf(call, userId),
    language: metadata.language ?? call.hostLanguage,
  });
  void afterMembershipChange(call);
}

function onDisconnected(call: LiveCall, p: RemoteParticipant) {
  // A rejoin with the same identity replaces the old connection: ignore the old one leaving.
  if (call.participants.get(p.identity)?.sid !== p.sid) return;
  call.participants.delete(p.identity);
  void afterMembershipChange(call);
  if (!call.participants.size) leaveWhenEmpty(call);
}

// When everyone has left, the hub leaves too after EMPTY_LEAVE_MS.
// LiveKit deletes the empty room itself in 20 secs
const EMPTY_LEAVE_MS = 2 * 60_000;
const emptyTimers = new Map<string, NodeJS.Timeout>();

function leaveWhenEmpty(call: LiveCall) {
  clearTimeout(emptyTimers.get(call.id));
  const timer = setTimeout(() => {
    emptyTimers.delete(call.id);
    if (call.participants.size || liveCalls.get(call.id) !== call) return;
    const agent = call.agent;
    call.agent = null;
    void endSpeech(call); // saves the transcript so far
    void agent?.close();
    console.log(`[call ${call.id}] everyone left: hub left the room`);
  }, EMPTY_LEAVE_MS);
  emptyTimers.set(call.id, timer.unref());
}

async function afterMembershipChange(call: LiveCall) {
  try {
    await syncLanguages(call);
    closeVoices(call, call.activeLanguages); // nobody listens in that language now
    const count = call.participants.size;
    if (count > call.peakParticipants) {
      call.peakParticipants = count;
      await repo.raisePeakParticipants(call.id, count);
    }
  } catch (error) {
    console.error(`[call ${call.id}] membership sync failed`, error);
  }
}

/** Active languages = languages of the people connected now. Writes only the flags that changed. */
async function syncLanguages(call: LiveCall) {
  if (liveCalls.get(call.id) !== call) return; // call has ended
  const before = call.activeLanguages;
  const now = new Set([...call.participants.values()].map((p) => p.language));
  call.activeLanguages = now;
  for (const code of now)
    if (!before.has(code)) await repo.setLanguageActive(call.id, code, true);
  for (const code of before)
    if (!now.has(code)) await repo.setLanguageActive(call.id, code, false);
}

export function requireHost(call: LiveCall, userId: string | null) {
  if (roleOf(call, userId) !== "host")
    throw new HttpError(403, "host_only", "Only the host can do this.");
}

function publicInfo(call: LiveCall) {
  return {
    id: call.id,
    title: call.title,
    joinCode: call.joinCode,
    hostLanguage: call.hostLanguage,
    startedAt: call.startedAt?.toISOString() ?? null,
    maxParticipants: call.maxParticipants,
    participantCount: call.participants.size,
  };
}

// --- API operations ----------------------------------------------------------

/** POST /calls */
export async function createCall(
  userId: string | null,
  input: z.infer<typeof NewCallReq>,
) {
  if (!userId)
    throw new HttpError(401, "sign_in_required", "Sign in to host a call.");
  const id = randomUUID();
  // Join codes are unique among live calls; on the rare clash, try another.
  for (let attempt = 1; ; attempt++) {
    try {
      const row = await repo.insertCall({
        id,
        joinCode: String(randomInt(1_000_000)).padStart(6, "0"),
        title: input.title,
        hostId: userId,
        hostLanguage: input.language,
        maxParticipants: input.maxParticipants,
        livekitRoom: `call-${id}`,
        languages: initialCallLanguages(input.language),
      });
      return { callId: id, joinCode: row.join_code };
    } catch (error) {
      if ((error as { code?: string }).code !== "23505" || attempt === 3)
        throw error;
    }
  }
}

/** GET /calls/code/:code */
export async function resolveJoinCode(code: string) {
  const callId = await repo.findLiveCallIdByCode(code);
  if (!callId)
    throw new HttpError(404, "code_not_found", "No live call with that code.");
  return { callId };
}

/** GET /calls/:id */
export async function getPublicInfo(callId: string) {
  return publicInfo(await loadLiveCall(callId));
}

/** POST /calls/:id/join: host, sub-hosts and guests. */
export async function joinCall(
  callId: string,
  caller: Caller,
  input: z.infer<typeof JoinCallReq>,
) {
  const call = await loadLiveCall(callId);
  // Past the time limit but not yet closed by the 30 s check.
  if (Date.now() - call.createdAt.getTime() >= CALL_LIMIT_MINUTES * 60_000)
    throw new HttpError(410, "call_ended", "This call has ended.");
  if (!env.livekitUrl || !env.livekitApiKey || !env.livekitApiSecret)
    throw new HttpError(503, "livekit_not_configured", "LiveKit key not set");

  // Accounts are "u:<userId>" on every device. Guests keep the identity from
  // their participant token, or get a new one.
  let identity = `u:${caller.userId}`;
  if (!caller.userId) {
    const previous = await verifyParticipantToken(
      caller.participantToken,
      callId,
    );
    identity = previous?.startsWith("g:") ? previous : `g:${randomUUID()}`;
  }
  if (call.removed.has(identity))
    throw new HttpError(403, "removed", "You were removed from this call.");

  const others = [...call.participants.keys()].filter(
    (i) => i !== identity,
  ).length;
  if (others >= call.maxParticipants)
    throw new HttpError(409, "call_full", "This call is full.");

  await ensureAgent(call);
  if (!call.seenIdentities.has(identity)) {
    call.seenIdentities.add(identity);
    await repo.incrementTotalParticipants(callId);
  }

  const role = roleOf(call, caller.userId);
  return {
    identity,
    role,
    participantToken: await signParticipantToken(callId, identity),
    livekit: {
      url: env.livekitUrl,
      token: await browserToken({
        room: call.livekitRoom,
        identity,
        name: input.name,
        metadata: { role, language: input.language },
        canSpeak: role !== "participant" || call.allowParticipantUnmute,
      }),
    },
    call: publicInfo(call),
  };
}

/** POST /calls/:id/start */
// Particiapants are sitting in the waiting room, for the moderators to click 'begin' or something so they can also join,
// this happens afterr `joinCall` happends from the hosts side
export async function startCall(callId: string, userId: string | null) {
  const call = await loadLiveCall(callId);
  requireHost(call, userId);
  call.startedAt = await repo.markStarted(callId);
  // Room metadata, not a one-off message, so people still connecting don't miss it.
  await setRoomMetadata(call);
  return publicInfo(call);
}

/** POST /calls/:id/language: anyone connected to the call. */
export async function changeLanguage(
  callId: string,
  caller: Caller,
  language: string,
) {
  const call = await loadLiveCall(callId);
  const identity = await verifyParticipantToken(
    caller.participantToken,
    callId,
  );
  const participant = identity ? call.participants.get(identity) : undefined;
  if (!identity || !participant)
    throw new HttpError(401, "not_in_call", "Join the call first.");

  if (participant.language !== language) {
    participant.language = language;
    const metadata: ParticipantMetadata = { role: participant.role, language };
    await Promise.all([
      call.agent?.reconcileAll(),
      syncLanguages(call),
      // Also on the LiveKit participant, so a restarted hub reads it back.
      livekit.room.updateParticipant(call.livekitRoom, identity, {
        metadata: JSON.stringify(metadata),
      }),
    ]);
  }
  return { language };
}

/** POST /calls/:id/end */
export async function endCall(callId: string, userId: string | null) {
  const call = await loadLiveCall(callId);
  requireHost(call, userId);

  const summary = (await finishCall(call))!;
  return {
    durationSeconds: summary.duration_seconds,
    totalParticipants: summary.total_participants,
    usedLanguages: summary.used_languages,
  };
}

// Shared by End call and the time limit: save the transcript, close the room, mark it completed.
async function finishCall(call: LiveCall) {
  await endSpeech(call);
  liveCalls.delete(call.id);
  await call.agent?.close();
  // Browsers see this as DisconnectReason.ROOM_DELETED and show the end screen.
  await livekit.room.deleteRoom(call.livekitRoom).catch(() => {});
  return repo.completeCall(call.id);
}

// Demo limit: every call ends 30 minutes after it was created, whoever is in it,
// so a call nobody ends can't keep a LiveKit room (and its billed minutes) open.
// Reads the database, so it also closes calls this process forgot after a restart.
const CALL_LIMIT_MINUTES = 30;

async function endExpiredCalls() {
  for (const { id, livekit_room } of await repo.findExpiredCalls(
    CALL_LIMIT_MINUTES,
  )) {
    const call = liveCalls.get(id);
    if (call) await finishCall(call);
    else {
      await livekit.room.deleteRoom(livekit_room).catch(() => {});
      await repo.completeCall(id);
    }
    console.log(`[call ${id}] ended: ${CALL_LIMIT_MINUTES}-minute limit`);
  }
}

setInterval(() => {
  endExpiredCalls().catch((error) =>
    console.error("[calls] time limit check failed:", error),
  );
}, 80_000).unref();
