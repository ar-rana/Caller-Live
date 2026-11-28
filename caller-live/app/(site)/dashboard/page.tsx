import { Suspense } from "react";
import type { Metadata } from "next";
import { Skeleton } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/page-container";
import { CreateCallCard } from "@/components/dashboard/create-call-card";
import { RecentCallsCard, RecentCallsSkeleton } from "@/components/dashboard/recent-calls-card";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <PageContainer className="gap-8">
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </PageContainer>
  );
}

async function Dashboard() {
  // proxy.ts already redirected requests without a session cookie; this is
  // the real check.
  const user = await requireUser("/dashboard");
  const firstName = user.name.split(/\s+/)[0] || user.name;

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome, {firstName}</h1>
        <p className="text-muted-foreground">
          Start a call or look back at your previous ones.
        </p>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-5">
        <CreateCallCard className="lg:col-span-3" />
        <Suspense fallback={<RecentCallsSkeleton className="lg:col-span-2" />}>
          <RecentCallsCard hostId={user.id} className="lg:col-span-2" />
        </Suspense>
      </div>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-5">
        <Skeleton className="h-96 lg:col-span-3" />
        <RecentCallsSkeleton className="lg:col-span-2" />
      </div>
    </>
  );
}
