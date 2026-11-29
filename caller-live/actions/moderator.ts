"use server";

import { hub, HubError } from "@/lib/hub";

// Moderator actions (host and sub-hosts). caller-hub checks the role from the
// verified user id, Errors come back as { error }

type Failure = { error: string };

function failure(error: unknown): Failure {
  if (error instanceof HubError) return { error: error.message };
  console.error("[actions/moderator]", error);
  return { error: "Couldn't reach the call server. Try again." };
}

const participant = (callId: string, identity: string, action: string) =>
  `/calls/${callId}/participants/${encodeURIComponent(identity)}/${action}`;

export async function muteParticipant(
  callId: string,
  identity: string,
  track: "microphone" | "camera" = "microphone",
) {
  return hub<{ muted: boolean }>(
    "POST",
    participant(callId, identity, "mute"),
    { callId, body: { track } },
  ).catch(failure);
}

export async function muteAll(callId: string) {
  return hub<{ muted: number }>("POST", `/calls/${callId}/mute-all`, {
    callId,
  }).catch(failure);
}

export async function setUnmutePolicy(callId: string, allow: boolean) {
  return hub<{ allow: boolean }>("POST", `/calls/${callId}/unmute-policy`, {
    callId,
    body: { allow },
  }).catch(failure);
}

export async function removeParticipant(callId: string, identity: string) {
  return hub<{ removed: boolean }>(
    "POST",
    participant(callId, identity, "remove"),
    { callId },
  ).catch(failure);
}

/** Host only. */
export async function setSubHost(
  callId: string,
  identity: string,
  subHost: boolean,
) {
  return hub<{ role: string }>(
    "POST",
    participant(callId, identity, "subhost"),
    { callId, body: { subHost } },
  ).catch(failure);
}
