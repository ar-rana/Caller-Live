import { jwtVerify, SignJWT } from "jose";
import { env } from "./env.js";

// Participant token: "identity X is in call Y". Issued by the hub, kept by
// Next in an httpOnly cookie, sent back on every live action. Guests have
// no user id, so this is how the hub recognises them.

const secret = new TextEncoder().encode(env.hubJwtSecret);

export function signParticipantToken(callId: string, identity: string) {
  return new SignJWT({ callId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(identity)
    .setExpirationTime("12h")
    .sign(secret);
}

/** The identity in the token, if it's valid and for this call. */
export async function verifyParticipantToken(token: string | null, callId: string): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload.callId === callId && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}
