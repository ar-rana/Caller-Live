import { createAuthClient } from "better-auth/react";

// Same-origin: the auth routes are served by this Next app at /api/auth.
export const authClient = createAuthClient();

export function signInWithGoogle(callbackURL = "/") {
  return authClient.signIn.social({ provider: "google", callbackURL });
}

export const { signOut, useSession } = authClient;
