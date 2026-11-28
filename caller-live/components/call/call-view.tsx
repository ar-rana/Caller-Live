"use client";

import * as React from "react";
import Link from "next/link";
import { PhoneOffIcon } from "lucide-react";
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
  | { kind: "ended"; summary?: CallSummary }; // summary only for the host who ended it

/** /live/[id]: lobby → call → end screen. */
export function CallView({ call, signedInName }: { call: CallInfo; signedInName: string | null }) {
  const [stage, setStage] = React.useState<Stage>({ kind: "lobby" });

  // Several signals can report the end (data message, room deleted, host's
  // own action); keep whichever summary arrived. A disconnect after the end
  // (unmounting the room) must not send people back to the lobby.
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

  if (stage.kind === "in-call") return <CallRoom join={stage.join} onLeft={onLeft} onEnded={onEnded} />;
  if (stage.kind === "ended") return <CallEnded summary={stage.summary} />;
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
