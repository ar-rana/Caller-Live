import { Suspense } from "react";
import type { Metadata } from "next";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/page-container";
import { PreJoinCard } from "@/components/call/pre-join-card";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Join call" };

// Open to guests: hosts and sub-hosts are recognised by their session, everyone
// else joins as a participant (caller-architecture.md 8.3).
export default function LivePage({ params }: PageProps<"/live/[id]">) {
  return (
    <PageContainer className="items-center justify-center">
      <Suspense fallback={<Skeleton className="h-[26rem] w-full max-w-md rounded-xl" />}>
        <Lobby params={params} />
      </Suspense>
    </PageContainer>
  );
}

async function Lobby({ params }: { params: PageProps<"/live/[id]">["params"] }) {
  const [{ id }, session] = await Promise.all([params, getSession()]);
  // TODO(Block B): fetch public call info (title, started?) from caller-hub
  // via Next, and 404 when the call doesn't exist or has ended.
  return (
    <PreJoinCard
      callId={id}
      signedInName={session?.user.name ?? null}
      className="w-full max-w-md"
    />
  );
}
