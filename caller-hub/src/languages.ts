// Language registry: the 22 scheduled languages plus English.
//
// KEEP IN SYNC: this file and languages.json are copied verbatim into
// caller-hub/src/. Edit both copies together.
//
// Adding a language = adding an entry to languages.json. No code change.
//
// - code:          canonical id used everywhere (DB keys, messages, URLs).
// - sttCode:       language_code for Sarvam Realtime Streaming STT
//                  (Odia is "or-IN" on that endpoint).
// - translateCode: target code for Azure Translator (e.g. "gom" for Konkani,
//                  "or" for Odia). All 23 checked against Azure's /languages list.
// - speechLang:    BCP-47 tag used to find a browser speechSynthesis voice.
//                  Voice availability is checked at runtime, not stored here.
// - stt/translate: whether the language is enabled for that stage. All are
//                  provisionally true until spike item 7 confirms coverage.
// - voice:         a translated voice (Sarvam TTS) exists for it. Only these 11
//                  are offered for speaking and listening (VOICE_LANGUAGES).
import registry from "./lib/languages.json" with { type: "json" };

export type LanguageCode = string;

export interface Language {
  code: LanguageCode;
  englishName: string;
  nativeName: string;
  dir: "ltr" | "rtl";
  sttCode: string;
  translateCode: string;
  speechLang: string;
  stt: boolean;
  translate: boolean;
  voice: boolean;
}

export const LANGUAGES: readonly Language[] = registry.languages as Language[];

/** Languages offered in the pickers and accepted by the hub: the ones with a voice. */
export const VOICE_LANGUAGES = LANGUAGES.filter((l) => l.voice);


const byCode = new Map(LANGUAGES.map((l) => [l.code, l]));

export function getLanguage(code: LanguageCode): Language | undefined {
  return byCode.get(code);
}

export function isLanguageCode(code: unknown): code is LanguageCode {
  return typeof code === "string" && byCode.has(code);
}

/** "தமிழ் – Tamil", or just "English" when both names match. */
export function languageLabel(code: LanguageCode): string {
  const l = byCode.get(code);
  if (!l) return code;
  return l.nativeName === l.englishName
    ? l.englishName
    : `${l.nativeName} – ${l.englishName}`;
}

/** Maps a Sarvam STT code (e.g. "or-IN") back to the registry code. */
export function fromSttCode(sttCode: string): Language | undefined {
  return LANGUAGES.find((l) => l.sttCode === sttCode);
}

// ---------------------------------------------------------------------------
// calls.languages JSON (caller-architecture.md section 20.2)
// ---------------------------------------------------------------------------

export interface CallLanguageEntry {
  /** At least one person in the call currently has this language. */
  active: boolean;
  /** Only what was spoken in this language, lines like "[mm:ss] Name: text". */
  transcript: string | null;
}

export interface CallLanguages {
  activeLanguages: Record<LanguageCode, CallLanguageEntry>;
  /** Every language used at any point, in order of first use. */
  usedLanguages: LanguageCode[];
}

/** Initial value when a call is created: every language inactive, host's active. */
export function initialCallLanguages(
  hostLanguage: LanguageCode,
): CallLanguages {
  const activeLanguages: Record<LanguageCode, CallLanguageEntry> = {};
  for (const l of LANGUAGES) {
    activeLanguages[l.code] = {
      active: l.code === hostLanguage,
      transcript: null,
    };
  }
  return { activeLanguages, usedLanguages: [hostLanguage] };
}
