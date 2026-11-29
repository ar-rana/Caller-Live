import Link from "next/link";
import { format } from "date-fns";
import { ChevronRightIcon, HistoryIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { EndedCallItem } from "@/components/dashboard/ended-call-item";
import { prisma } from "@/lib/prisma";
import { getLanguage, type CallLanguages } from "@/lib/languages";
import { formatDuration } from "@/lib/format";

export async function RecentCallsCard({
  hostId,
  className,
}: {
  hostId: string;
  className?: string;
}) {
  const calls = await prisma.call.findMany({
    where: { hostId },
    orderBy: { createdAt: "desc" },
    take: 8,
    select: {
      id: true,
      title: true,
      status: true,
      hostLanguage: true,
      createdAt: true,
      durationSeconds: true,
      totalParticipants: true,
      languages: true,
    },
  });

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Recent calls</CardTitle>
        <CardDescription>
          Your last {calls.length || "few"} calls.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {calls.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HistoryIcon />
              </EmptyMedia>
              <EmptyTitle>No calls yet</EmptyTitle>
              <EmptyDescription>
                Calls you host will show up here. Open an ended call to download
                its transcript.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ItemGroup className="gap-1">
            {calls.map((call) => {
              const language =
                getLanguage(call.hostLanguage)?.englishName ??
                call.hostLanguage;
              const details = [
                format(call.createdAt, "d MMM, HH:mm"),
                language,
                call.durationSeconds != null &&
                  formatDuration(call.durationSeconds),
                `${call.totalParticipants} joined`,
              ].filter(Boolean);
              if (call.status === "completed") {
                // Only line counts go to the browser; the text is downloaded on demand.
                const transcripts = Object.entries(
                  (call.languages as unknown as CallLanguages).activeLanguages,
                )
                  .filter(([, entry]) => entry.transcript)
                  .map(([code, entry]) => ({
                    code,
                    lines: entry.transcript!.split("\n").length,
                  }));
                return (
                  <EndedCallItem
                    key={call.id}
                    id={call.id}
                    title={call.title}
                    details={details.join(" · ")}
                    transcripts={transcripts}
                  />
                );
              }

              return (
                <Item
                  key={call.id}
                  size="sm"
                  render={<Link href={`/live/${call.id}`} />}
                >
                  <ItemContent>
                    <ItemTitle className="truncate">{call.title}</ItemTitle>
                    <ItemDescription>{details.join(" · ")}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Badge>Live</Badge>
                    <ChevronRightIcon
                      className="text-muted-foreground"
                      aria-hidden
                    />
                  </ItemActions>
                </Item>
              );
            })}
          </ItemGroup>
        )}
      </CardContent>
    </Card>
  );
}

export function RecentCallsSkeleton({ className }: { className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-24" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}
