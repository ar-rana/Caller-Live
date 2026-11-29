"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { GoogleIcon } from "@/components/auth/google-icon";
import { signInWithGoogle } from "@/lib/auth-client";

export function GoogleSignInButton({
  callbackURL,
  configured = true,
}: {
  callbackURL: string;
  /** False when GOOGLE_CLIENT_ID/SECRET aren't set (app started without keys). */
  configured?: boolean;
}) {
  const [pending, setPending] = React.useState(false);

  async function onClick() {
    if (!configured)
      return void toast.add({
        type: "error",
        title: "Google sign-in key not set",
      });
    setPending(true);
    // On success the browser navigates to Google, so pending stays true.
    const { error } = await signInWithGoogle(callbackURL);
    if (error) {
      setPending(false);
      toast.add({
        type: "error",
        title: "Couldn't start Google sign-in",
        description: error.message ?? "Please try again.",
      });
    }
  }

  return (
    <Button
      variant="outline"
      size="lg"
      className="w-full"
      onClick={onClick}
      disabled={pending}
    >
      {pending ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <GoogleIcon data-icon="inline-start" />
      )}
      Continue with Google
    </Button>
  );
}
