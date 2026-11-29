// Single language Provider interface. Uses our registry language codes (e.g. "hi-IN").
// Swap the export at the bottom to change providers.

export interface Translator {
  // Auto-detects source language and returns a map of targetCode -> translatedText (skips unsupported targets).
  translate(text: string, targets: string[]): Promise<Record<string, string>>;
}

export { azureTranslator as translator } from "./az-translate.js";
