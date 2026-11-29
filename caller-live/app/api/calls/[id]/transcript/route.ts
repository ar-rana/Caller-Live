import type { NextRequest } from "next/server";
import { format } from "date-fns";
import { prisma } from "@/lib/prisma";
import { getUserId } from "@/lib/session";
import { formatDuration } from "@/lib/format";
import { getLanguage, type CallLanguages } from "@/lib/languages";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /api/calls/:id/transcript[?lang=hi-IN]
// Host-only .txt download: one section per spoken language, or just `lang`.
export async function GET(request: NextRequest, ctx: RouteContext<"/api/calls/[id]/transcript">) {
  const { id } = await ctx.params;
  const userId = await getUserId();
  const call = UUID.test(id)
    ? await prisma.call.findUnique({
        where: { id },
        select: { title: true, hostId: true, createdAt: true, durationSeconds: true, totalParticipants: true, languages: true },
      })
    : null;
  // Same answer for "missing" and "not yours", so ids can't be probed.
  if (!call || !userId || call.hostId !== userId) return new Response("Not found", { status: 404 });

  const lang = request.nextUrl.searchParams.get("lang");
  const sections = Object.entries((call.languages as unknown as CallLanguages).activeLanguages)
    .filter(([code, entry]) => entry.transcript && (!lang || code === lang))
    .map(([code, entry]) => `=== ${getLanguage(code)?.englishName ?? code} (${code}) ===\n${entry.transcript}`);

  const header = [
    call.title,
    [
      format(call.createdAt, "d MMM yyyy, HH:mm"),
      call.durationSeconds != null && formatDuration(call.durationSeconds),
      `${call.totalParticipants} joined`,
    ]
      .filter(Boolean)
      .join(" · "),
  ].join("\n");
  const body = `${header}\n\n${sections.join("\n\n") || "Nothing was transcribed in this call."}\n`;

  const slug = call.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "call";
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}${lang ? `-${lang}` : ""}-transcript.txt"`,
    },
  });
}
