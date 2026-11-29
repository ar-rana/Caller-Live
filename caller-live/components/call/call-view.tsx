"use client";

import * as React from "react";
import Link from "next/link";
import { PhoneOffIcon, UserXIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { toast } from "@/components/ui/toast";
import { CallRoom } from "@/components/call/call-room";
import { PreJoinCard } from "@/components/call/pre-join-card";
import { formatDuration } from "@/lib/format";
import type { CallInfo, CallSummary, JoinResult } from "@/lib/hub";
import { languageLabel } from "@/lib/languages";

type Stage =
  | { kind: "lobby" }
  | { kind: "in-call"; join: JoinResult }
  | { kind: "ended"; summary?: CallSummary } // summary only for the host who ended it
  | { kind: "removed" };

/** /live/[id]: lobby → call → end screen. */
export function CallView({ call, signedInName }: { call: CallInfo; signedInName: string | null }) {
  const [stage, setStage] = React.useState<Stage>({ kind: "lobby" });

  // The end can be reported twice (room deleted + host's End); keep the summary.
  // A disconnect after the end must not send people back to the lobby.
  const onEnded = React.useCallback((summary?: CallSummary) => {
    setStage((s) => ({ kind: "ended", summary: summary ?? (s.kind === "ended" ? s.summary : undefined) }));
  }, []);
  const onLeft = React.useCallback(() => {
    setStage((s) => {
      if (s.kind !== "in-call") return s;
      toast.add({ type: "info", title: "You left the call", description: "Join again any time while it's live." });
      return { kind: "lobby" };
    });
  }, []);

  if (stage.kind === "in-call")
    return <CallRoom join={stage.join} onLeft={onLeft} onEnded={onEnded} onRemoved={() => setStage({ kind: "removed" })} />;
  if (stage.kind === "ended") return <CallEnded summary={stage.summary} />;
  if (stage.kind === "removed") return <CallRemoved />;
  return (
    <PreJoinCard
      call={call}
      signedInName={signedInName}
      onJoined={(join) => setStage({ kind: "in-call", join })}
      className="w-full max-w-md"
    />
  );
}

function CallEnded({ summary }: { summary?: CallSummary }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PhoneOffIcon />
        </EmptyMedia>
        <EmptyTitle>The call has ended</EmptyTitle>
        <EmptyDescription>
          {summary
            ? `${formatDuration(summary.durationSeconds)} · ${summary.totalParticipants} joined · ${summary.usedLanguages
                .map(languageLabel)
                .join(", ")}`
            : "Thanks for joining."}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link href={summary ? "/dashboard" : "/"} className={buttonVariants({ variant: "outline" })}>
          {summary ? "Back to dashboard" : "Home"}
        </Link>
      </EmptyContent>
    </Empty>
  );
}

function CallRemoved() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <UserXIcon />
        </EmptyMedia>
        <EmptyTitle>You were removed from this call</EmptyTitle>
        <EmptyDescription>A moderator removed you. You can&apos;t rejoin this call.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Home
        </Link>
      </EmptyContent>
    </Empty>
  );
}
