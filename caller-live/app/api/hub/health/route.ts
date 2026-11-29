import { connection } from "next/server";

// GET /api/hub/health: pinged every 55 s from an open call screen, so both the
// web app and the hub get traffic and Azure Container Apps doesn't scale them to zero mid-call.
export async function GET() {
  await connection(); // request-time only, never prerendered
  const res = await fetch(`${process.env.HUB_URL}/health`).catch(() => null);
  return Response.json({ ok: !!res?.ok }, { status: res?.ok ? 200 : 503 });
}
