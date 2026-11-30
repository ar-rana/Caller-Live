import * as z from "zod";
import { getLanguage } from "../languages.js";

// Prototype limit: 2-25 people per call. Enforced here, not in the database.
// Same numbers as caller-live/lib/call-limits.ts.
const MIN_PARTICIPANTS = 2;
const MAX_PARTICIPANTS = 25;

// Only languages with a translated voice can be chosen (see VOICE_LANGUAGES).
const LanguageCode = z
  .string()
  .refine((code) => !!getLanguage(code)?.voice, "Unsupported language");

export const CallId = z.uuid();

export const JoinCode = z.string().regex(/^\d{6}$/, "Join code is 6 digits");

export const NewCallReq = z.object({
  title: z.string().trim().min(1).max(120),
  language: LanguageCode,
  maxParticipants: z.int().min(MIN_PARTICIPANTS).max(MAX_PARTICIPANTS),
});

export const JoinCallReq = z.object({
  name: z.string().trim().min(1).max(40),
  language: LanguageCode,
});

export const ChangeLanguageReq = z.object({ language: LanguageCode });

// LiveKit identity: "u:<userId>" for signed-in users, "g:<uuid>" for guests.
export const Identity = z
  .string()
  .regex(/^[ug]:[0-9a-f-]{36}$/, "Unknown participant");

export const MuteReq = z.object({
  track: z.enum(["microphone", "camera"]).default("microphone"),
});

export const UnmutePolicyReq = z.object({ allow: z.boolean() });

export const SubHostReq = z.object({ subHost: z.boolean() });
