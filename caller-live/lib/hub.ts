import "server-only";
import { cookies } from "next/headers";
import { getUserId } from "@/lib/session";

// Server-side client for caller-hub. Only Next talks to the hub: it adds the
// internal key, the verified user id (none for guests), and the call's
// participant cookie. See docs/auth-flow.md.

export class HubError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** httpOnly cookie holding the hub's participant token for one call. */
export const participantCookie = (callId: string) => `caller-pt-${callId}`;

export async function hub<T>(
  method: "GET" | "POST",
  path: string,
  { callId, body }: { callId?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "x-hub-key": process.env.HUB_INTERNAL_KEY!,
  };
  const userId = await getUserId();
  if (userId) headers["x-user-id"] = userId;
  if (callId) {
    if (!UUID.test(callId))
      throw new HubError(404, "call_not_found", "This call doesn't exist.");
    const token = (await cookies()).get(participantCookie(callId))?.value;
    if (token) headers["x-participant-token"] = token;
  }
  if (body !== undefined) headers["content-type"] = "application/json";

  const res = await fetch(process.env.HUB_URL + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new HubError(res.status, data.error, data.message);
  return data as T;
}

// Response shapes from caller-hub/src/calls/service.ts.

export interface CallInfo {
  id: string;
  title: string;
  joinCode: string;
  hostLanguage: string;
  startedAt: string | null;
  maxParticipants: number;
  participantCount: number;
}

export interface JoinResult {
  identity: string;
  role: "host" | "subhost" | "participant";
  livekit: { url: string; token: string };
  call: CallInfo;
}

export interface CallSummary {
  durationSeconds: number;
  totalParticipants: number;
  usedLanguages: string[];
}
