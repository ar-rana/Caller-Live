import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Wordmark } from "@/components/brand/logo";
import { PageContainer } from "@/components/layout/page-container";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { getSession } from "@/lib/session";
import { safeRedirectPath } from "@/lib/format";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <PageContainer className="items-center justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Wordmark className="mx-auto mb-3 h-9" />
          <CardTitle>Sign in to host</CardTitle>
          <CardDescription>
            Hosts and sub-hosts need an account. Participants can join without
            one.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-9 w-full" />}>
            <SignInAction searchParams={searchParams} />
          </Suspense>
        </CardContent>
      </Card>
    </PageContainer>
  );
}

async function SignInAction({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const next = safeRedirectPath((await searchParams).next);
  if (await getSession()) redirect(next);
  // The app runs without keys (e.g. docker compose with no .env); the button then shows "key not set".
  const configured = !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET;
  return <GoogleSignInButton callbackURL={next} configured={configured} />;
}
