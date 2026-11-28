import { Suspense } from "react";
import type { Metadata } from "next";
import { PhoneOffIcon } from "lucide-react";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/page-container";
import { PreJoinCard } from "@/components/call/pre-join-card";
import { hub, HubError, type CallInfo } from "@/lib/hub";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Join call" };

// Open to guests. Hosts and sub-hosts are recognised by their session.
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
  const { id } = await params;
  const [call, session] = await Promise.all([
    hub<CallInfo>("GET", `/calls/${id}`, { callId: id }).catch((error) => {
      if (error instanceof HubError && (error.status === 404 || error.status === 410)) return null;
      throw error;
    }),
    getSession(),
  ]);

  if (!call) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <PhoneOffIcon />
          </EmptyMedia>
          <EmptyTitle>This call isn&apos;t live</EmptyTitle>
          <EmptyDescription>It has ended, or the link is wrong. Check with the host.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return <PreJoinCard call={call} signedInName={session?.user.name ?? null} className="w-full max-w-md" />;
}
