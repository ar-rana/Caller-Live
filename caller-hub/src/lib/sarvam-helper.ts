import { SarvamAIClient } from "sarvamai";
import { env } from "./env.js";

// Shared by the Sarvam STT and TTS providers.

export const sarvam = new SarvamAIClient({ apiSubscriptionKey: env.sarvamApiKey });

export type SarvamFailure = "credits" | "auth" | "rate_limit";

/** Recognises account problems in a Sarvam error text (credits, key, rate limit). */
export function sarvamFailure(text: string): { reason: SarvamFailure; message: string } | null {
  if (/\b429\b|rate.?limit/i.test(text))
    return { reason: "rate_limit", message: "Sarvam rate limit reached - try again shortly" };
  if (/\b402\b|credit|quota|insufficient|balance/i.test(text))
    return { reason: "credits", message: "Sarvam credits consumed - new credits required" };
  if (/\b40[13]\b|invalid_subscription_key|api.?key|unauthori[sz]ed|forbidden/i.test(text))
    return { reason: "auth", message: "Sarvam API key rejected - check SARVAM_API_KEY" };
  return null;
}
