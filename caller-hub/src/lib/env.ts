function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`caller-hub: missing env ${name}`);
  return value;
}

// Cloud keys are optional so the app still starts without them (the site
// opens; calls and subtitles fail with a clear message when used).
const CLOUD_KEYS = [
  "LIVEKIT_URL",
  "LIVEKIT_API_KEY",
  "LIVEKIT_API_SECRET",
  "SARVAM_API_KEY",
  "AZURE_TRANSLATOR_KEY",
  "AZURE_TRANSLATOR_REGION",
] as const;
const optional = (name: (typeof CLOUD_KEYS)[number]) => process.env[name] ?? "";

export const missingCloudKeys = CLOUD_KEYS.filter((name) => !process.env[name]);

export const env = {
  port: Number(process.env.PORT ?? 4000),
  // Only Next should reach the hub. Use 0.0.0.0 inside Docker.
  host: process.env.HUB_HOST ?? "127.0.0.1",
  databaseUrl: required("DATABASE_URL"),
  livekitUrl: optional("LIVEKIT_URL"),
  livekitApiKey: optional("LIVEKIT_API_KEY"),
  livekitApiSecret: optional("LIVEKIT_API_SECRET"),
  hubInternalKey: required("HUB_INTERNAL_KEY"),
  hubJwtSecret: required("HUB_JWT_SECRET"),
  sarvamApiKey: optional("SARVAM_API_KEY"),
  azureTranslatorKey: optional("AZURE_TRANSLATOR_KEY"),
  azureTranslatorRegion: optional("AZURE_TRANSLATOR_REGION"),
};
