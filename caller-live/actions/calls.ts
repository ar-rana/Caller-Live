"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hub, HubError, participantCookie, type CallInfo, type JoinResult } from "@/lib/hub";

// Server actions for calls. Each one forwards to caller-hub, which checks
// input and permissions. Errors come back as { error } because Next hides
// thrown messages in production.

type Failure = { error: string };

function failure(error: unknown): Failure {
  if (error instanceof HubError) return { error: error.message };
  console.error("[actions/calls]", error);
  return { error: "Couldn't reach the call server. Try again." };
}

export async function createCall(input: { title: string; language: string; maxParticipants: number }) {
  let callId: string;
  try {
    ({ callId } = await hub<{ callId: string }>("POST", "/calls", { body: input }));
  } catch (error) {
    return failure(error);
  }
  redirect(`/live/${callId}`);
}

export async function findCallByCode(code: string) {
  let callId: string;
  try {
    ({ callId } = await hub<{ callId: string }>("GET", `/calls/code/${encodeURIComponent(code)}`));
  } catch (error) {
    return failure(error);
  }
  redirect(`/live/${callId}`);
}

/** Joins and stores the participant token; returns what the browser needs for LiveKit. */
export async function joinCall(callId: string, input: { name: string; language: string }) {
  try {
    const { participantToken, ...result } = await hub<JoinResult & { participantToken: string }>(
      "POST",
      `/calls/${callId}/join`,
      { callId, body: input },
    );
    (await cookies()).set(participantCookie(callId), participantToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 12 * 60 * 60, // same as the token
    });
    return result;
  } catch (error) {
    return failure(error);
  }
}

export async function startCall(callId: string): Promise<CallInfo | Failure> {
  return hub<CallInfo>("POST", `/calls/${callId}/start`, { callId }).catch(failure);
}

export async function changeLanguage(callId: string, language: string): Promise<{ language: string } | Failure> {
  return hub<{ language: string }>("POST", `/calls/${callId}/language`, { callId, body: { language } }).catch(failure);
}

export async function endCall(callId: string) {
  return hub<{ durationSeconds: number; totalParticipants: number; usedLanguages: string[] }>(
    "POST",
    `/calls/${callId}/end`,
    { callId },
  ).catch(failure);
}
