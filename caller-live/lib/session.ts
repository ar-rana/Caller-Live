import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

// Reads the session at request time. With cacheComponents on, call this only
// from inside a <Suspense> boundary (or a route handler).
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

// The verified user id that Next forwards to caller-hub, or null for guests.
export async function getUserId(): Promise<string | null> {
  const session = await getSession();
  return session?.user.id ?? null;
}
