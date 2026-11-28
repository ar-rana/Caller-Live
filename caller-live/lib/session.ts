import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

// Reads the session at request time. With cacheComponents on, call these only
// from inside a <Suspense> boundary (or a route handler / server action).
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

/** The signed-in user, or a redirect to /login that returns to `returnTo`. */
export async function requireUser(returnTo = "/dashboard") {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return session.user;
}

// The verified user id that Next forwards to caller-hub, or null for guests.
export async function getUserId(): Promise<string | null> {
  const session = await getSession();
  return session?.user.id ?? null;
}
