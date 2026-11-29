import { TrackSource, type ParticipantInfo } from "livekit-server-sdk";
import { HttpError } from "../lib/http.js";
import {
  browserPermission,
  livekit,
  setRoomMetadata,
  type ParticipantMetadata,
} from "../lib/livekit.js";
import * as repo from "./repo.js";
import { loadLiveCall, requireHost } from "./service.js";
import { roleOf, type LiveCall, type Role } from "./state.js";

// Moderation. The host and sub-hosts moderate; a sub-host
// can't act on the host or another sub-host. Only the host appoints sub-hosts.

const MAX_SUB_HOSTS = 5;

// message sent to the person affected.
export interface ModerationNotice {
  message: string;
}

// Loads the call and checks the caller is the host or a sub-host.
async function asModerator(callId: string, userId: string | null) {
  const call = await loadLiveCall(callId);
  const role = roleOf(call, userId);
  if (role === "participant")
    throw new HttpError(
      403,
      "moderators_only",
      "Only the host and sub-hosts can do this.",
    );
  return { call, role };
}

// The person being acted on. They must be in the call, and they can't be the host
// (or another sub-host when the actor is a sub-host).
function targetOf(call: LiveCall, actor: Role, identity: string) {
  const target = call.participants.get(identity);
  if (!target)
    throw new HttpError(404, "not_in_call", "That person isn't in the call.");
  if (
    target.role === "host" ||
    (actor === "subhost" && target.role === "subhost")
  )
    throw new HttpError(
      403,
      "not_allowed",
      "You can't do that to the host or another sub-host.",
    );
  return target;
}

// Server-side mute of one person's mic or camera tracks. Returns false if they
// were already muted, so we don't send a pointless notice.
async function muteSource(
  call: LiveCall,
  info: ParticipantInfo,
  source: TrackSource,
) {
  const tracks = info.tracks.filter((t) => t.source === source && !t.muted);
  await Promise.all(
    tracks.map((t) =>
      livekit.room.mutePublishedTrack(
        call.livekitRoom,
        info.identity,
        t.sid,
        true,
      ),
    ),
  );
  return tracks.length > 0;
}

// Tells only the affected people what happened like "A moderator muted you"
function notify(call: LiveCall, identities: string[], message: string) {
  if (identities.length)
    void call.agent?.send(
      "moderation_notice",
      { message } satisfies ModerationNotice,
      identities,
    );
}

// POST /calls/:id/participants/:identity/mute
// Mutes one person's mic, or turns off their camera. They can turn it back on.
export async function muteParticipant(
  callId: string,
  userId: string | null,
  identity: string,
  track: "microphone" | "camera",
) {
  const { call, role } = await asModerator(callId, userId);
  targetOf(call, role, identity);
  const info = await livekit.room.getParticipant(call.livekitRoom, identity);
  const camera = track === "camera";
  const muted = await muteSource(
    call,
    info,
    camera ? TrackSource.CAMERA : TrackSource.MICROPHONE,
  );
  if (muted)
    notify(
      call,
      [identity],
      camera ? "A moderator turned off your camera." : "A moderator muted you.",
    );
  return { muted };
}

// POST /calls/:id/mute-all
// Mutes every participant's mic (not the host's or sub-hosts'), e.g. to quiet a noisy call.
export async function muteAll(callId: string, userId: string | null) {
  const { call } = await asModerator(callId, userId);
  const everyone = await livekit.room.listParticipants(call.livekitRoom);
  const targets = everyone.filter(
    (p) => call.participants.get(p.identity)?.role === "participant",
  );
  const results = await Promise.all(
    targets.map((p) => muteSource(call, p, TrackSource.MICROPHONE)),
  );
  const muted = targets.filter((_, i) => results[i]).map((p) => p.identity);
  notify(call, muted, "A moderator muted everyone.");
  return { muted: muted.length };
}

// POST /calls/:id/unmute-policy
// Turns "Allow participants to unmute" on or off by adding or removing their mic
export async function setUnmutePolicy(
  callId: string,
  userId: string | null,
  allow: boolean,
) {
  const { call } = await asModerator(callId, userId);
  call.allowParticipantUnmute = allow;
  await repo.setAllowParticipantUnmute(callId, allow);
  // New joiners get the same rule from their token (joinCall).
  await Promise.all(
    [...call.participants]
      .filter(([, p]) => p.role === "participant")
      .map(([identity]) =>
        livekit.room.updateParticipant(call.livekitRoom, identity, {
          permission: browserPermission(allow),
        }),
      ),
  );
  await setRoomMetadata(call);
  return { allow };
}

// POST /calls/:id/participants/:identity/remove
// Kicks someone out and blocks them from joining again (joinCall checks call.removed).
export async function removeParticipant(
  callId: string,
  userId: string | null,
  identity: string,
) {
  const { call, role } = await asModerator(callId, userId);
  targetOf(call, role, identity);
  call.removed.add(identity);
  // The browser sees DisconnectReason.PARTICIPANT_REMOVED.
  await livekit.room.removeParticipant(call.livekitRoom, identity);
  return { removed: true };
}

// POST /calls/:id/participants/:identity/subhost
// Host makes a signed-in person a sub-host (max 5) or demotes them. Saved in
// call_sub_hosts so the role survives a hub restart or rejoin.
export async function setSubHost(
  callId: string,
  userId: string | null,
  identity: string,
  subHost: boolean,
) {
  const call = await loadLiveCall(callId);
  requireHost(call, userId);
  const target = targetOf(call, "host", identity);
  if (!identity.startsWith("u:"))
    throw new HttpError(
      400,
      "guest",
      "Guests can't be sub-hosts. They need to sign in first.",
    );

  const targetUserId = identity.slice(2);
  if (subHost && !call.subHostIds.has(targetUserId)) {
    if (call.subHostIds.size >= MAX_SUB_HOSTS)
      throw new HttpError(
        409,
        "too_many_sub_hosts",
        `A call can have at most ${MAX_SUB_HOSTS} sub-hosts.`,
      );
    await repo.addSubHost(callId, targetUserId);
    call.subHostIds.add(targetUserId);
  } else if (!subHost && call.subHostIds.has(targetUserId)) {
    await repo.removeSubHost(callId, targetUserId);
    call.subHostIds.delete(targetUserId);
  }

  target.role = roleOf(call, targetUserId);
  // Their browser reads the role from metadata (badge, moderator controls).
  const metadata: ParticipantMetadata = {
    role: target.role,
    language: target.language,
  };
  await livekit.room.updateParticipant(call.livekitRoom, identity, {
    metadata: JSON.stringify(metadata),
    permission: browserPermission(subHost || call.allowParticipantUnmute),
  });
  return { role: target.role };
}
