import { pool } from "../lib/db.js";
import type { CallLanguages } from "../languages.js";

// All SQL for the `calls` and `call_sub_hosts` tables.
// Language flags are updated with targeted jsonb_set calls so
// they never overwrite transcript text appended elsewhere.

export interface CallRow {
  id: string;
  join_code: string;
  title: string;
  status: "live" | "completed";
  host_id: string;
  host_language: string;
  max_participants: number;
  allow_participant_unmute: boolean;
  livekit_room: string;
  started_at: Date | null;
  created_at: Date;
}

const CALL_COLUMNS = `id, join_code, title, status, host_id, host_language, max_participants,
  allow_participant_unmute, livekit_room, started_at, created_at`;

export async function insertCall(row: {
  id: string;
  joinCode: string;
  title: string;
  hostId: string;
  hostLanguage: string;
  maxParticipants: number;
  livekitRoom: string;
  languages: CallLanguages;
}): Promise<CallRow> {
  const { rows } = await pool.query<CallRow>(
    `INSERT INTO calls (id, join_code, title, host_id, host_language, max_participants, livekit_room, languages)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${CALL_COLUMNS}`,
    [
      row.id,
      row.joinCode,
      row.title,
      row.hostId,
      row.hostLanguage,
      row.maxParticipants,
      row.livekitRoom,
      row.languages,
    ],
  );
  return rows[0]!;
}

export async function findCall(id: string): Promise<CallRow | null> {
  const { rows } = await pool.query<CallRow>(
    `SELECT ${CALL_COLUMNS} FROM calls WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function findLiveCallIdByCode(
  code: string,
): Promise<string | null> {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT id FROM calls WHERE join_code = $1 AND status = 'live'`,
    [code],
  );
  return rows[0]?.id ?? null;
}

export async function findSubHostIds(callId: string): Promise<string[]> {
  const { rows } = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM call_sub_hosts WHERE call_id = $1`,
    [callId],
  );
  return rows.map((r) => r.user_id);
}

/**
 * Sets activeLanguages[code].active, and adds the code to usedLanguages
 * when it becomes active. One statement, so no transaction needed.
 */
export async function setLanguageActive(
  callId: string,
  code: string,
  active: boolean,
) {
  await pool.query(
    `UPDATE calls
        SET languages = jsonb_set(
              jsonb_set(languages, ARRAY['activeLanguages', $2, 'active'], to_jsonb($3::boolean)),
              '{usedLanguages}',
              CASE WHEN $3 AND NOT (languages->'usedLanguages') ? $2
                   THEN (languages->'usedLanguages') || to_jsonb($2::text)
                   ELSE languages->'usedLanguages' END)
      WHERE id = $1`,
    [callId, code, active],
  );
}

/** Appends lines to activeLanguages[code].transcript (newline-separated). */
export async function appendTranscript(callId: string, code: string, text: string) {
  await pool.query(
    `UPDATE calls
        SET languages = jsonb_set(languages, ARRAY['activeLanguages', $2, 'transcript'],
              to_jsonb(COALESCE(languages #>> ARRAY['activeLanguages', $2, 'transcript'] || E'\\n', '') || $3::text))
      WHERE id = $1`,
    [callId, code, text],
  );
}

export async function incrementTotalParticipants(callId: string) {
  await pool.query(
    `UPDATE calls SET total_participants = total_participants + 1 WHERE id = $1`,
    [callId],
  );
}

export async function raisePeakParticipants(callId: string, count: number) {
  await pool.query(
    `UPDATE calls SET peak_participants = GREATEST(peak_participants, $2) WHERE id = $1`,
    [callId, count],
  );
}

/** Sets started_at once; returns the (possibly earlier) start time. */
export async function markStarted(callId: string): Promise<Date> {
  const { rows } = await pool.query<{ started_at: Date }>(
    `UPDATE calls SET started_at = COALESCE(started_at, now()) WHERE id = $1 RETURNING started_at`,
    [callId],
  );
  return rows[0]!.started_at;
}

/** Live calls created more than `minutes` ago (the demo time limit). */
export async function findExpiredCalls(minutes: number) {
  const { rows } = await pool.query<{ id: string; livekit_room: string }>(
    `SELECT id, livekit_room FROM calls
      WHERE status = 'live' AND created_at < now() - make_interval(mins => $1)`,
    [minutes],
  );
  return rows;
}

export async function completeCall(callId: string) {
  const { rows } = await pool.query<{
    duration_seconds: number;
    total_participants: number;
    used_languages: string[];
  }>(
    `UPDATE calls
        SET status = 'completed',
            ended_at = now(),
            duration_seconds = GREATEST(0, EXTRACT(EPOCH FROM now() - COALESCE(started_at, created_at)))::int,
            languages = jsonb_set(
              languages,
              '{activeLanguages}',
              COALESCE((SELECT jsonb_object_agg(key, value || '{"active": false}'::jsonb)
                          FROM jsonb_each(languages->'activeLanguages')), '{}'::jsonb))
      WHERE id = $1 AND status = 'live'
      RETURNING duration_seconds, total_participants,
                ARRAY(SELECT jsonb_array_elements_text(languages->'usedLanguages')) AS used_languages`,
    [callId],
  );
  return rows[0] ?? null;
}

export async function setAllowParticipantUnmute(callId: string, allow: boolean) {
  await pool.query(
    `UPDATE calls SET allow_participant_unmute = $2 WHERE id = $1`,
    [callId, allow],
  );
}

export async function addSubHost(callId: string, userId: string) {
  await pool.query(
    `INSERT INTO call_sub_hosts (call_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [callId, userId],
  );
}

export async function removeSubHost(callId: string, userId: string) {
  await pool.query(
    `DELETE FROM call_sub_hosts WHERE call_id = $1 AND user_id = $2`,
    [callId, userId],
  );
}
