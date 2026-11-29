import { env } from "../../lib/env.js";
import { getLanguage } from "../../languages.js";
import type { Translator } from "./index.js";

const ENDPOINT =
  "https://api.cognitive.microsofttranslator.com/translate?api-version=3.0";
const TIMEOUT_MS = 5_000;
const RETRY_DELAY_MS = 1_000;

interface AzureResult {
  detectedLanguage?: { language: string; score: number };
  translations: { text: string; to: string }[];
}

export const azureTranslator: Translator = {
  async translate(text, targets) {
    if (!env.azureTranslatorKey) throw new Error("Azure Translator key not set");
    // Our codes -> Azure codes, skipping languages without translation.
    const ours: string[] = [];
    const azure: string[] = [];
    for (const code of new Set(targets)) {
      const language = getLanguage(code);
      if (!language?.translate) continue;
      ours.push(code);
      azure.push(language.translateCode);
    }
    if (!text.trim() || !ours.length) return {};

    const url =
      ENDPOINT + azure.map((to) => `&to=${encodeURIComponent(to)}`).join("");
    const [result] = (await (await post(url, text)).json()) as AzureResult[];
    // `translations` follows the order of the `to` params.
    return Object.fromEntries(
      result!.translations.map((t, i) => [ours[i]!, t.text]),
    );
  },
};

/** POSTs one text; retries once on 429 (rate/quota) or 5xx. */
async function post(
  url: string,
  text: string,
  retry = true,
): Promise<Response> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": env.azureTranslatorKey,
      "Ocp-Apim-Subscription-Region": env.azureTranslatorRegion,
      "Content-Type": "application/json; charset=UTF-8",
    },
    body: JSON.stringify([{ Text: text }]),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.ok) return res;
  if (retry && (res.status === 429 || res.status >= 500)) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    return post(url, text, false);
  }
  const body = (await res.json().catch(() => null)) as {
    error?: { code: number; message: string };
  } | null;
  throw new Error(
    `Azure Translator ${res.status}${body?.error ? ` ${body.error.code}: ${body.error.message}` : ""}`,
  );
}
