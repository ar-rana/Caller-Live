import { connection } from "next/server";

// GET /api/hub/health: health check. `ok`, `dbOk` for DB.
export async function GET() {
  await connection(); // request-time only, never prerendered
  const res = await fetch(`${process.env.HUB_URL}/health`).catch(() => null);
  const hub = res?.ok
    ? ((await res.json().catch(() => null)) as { dbOk?: boolean } | null)
    : null;
  return Response.json(
    { ok: !!hub, dbOk: !!hub?.dbOk },
    { status: hub ? 200 : 503 },
  );
}
