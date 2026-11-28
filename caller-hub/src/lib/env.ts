function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`caller-hub: missing env ${name}`);
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  // Only Next should reach the hub. Use 0.0.0.0 inside Docker.
  host: process.env.HUB_HOST ?? "127.0.0.1",
  databaseUrl: required("DATABASE_URL"),
  livekitUrl: required("LIVEKIT_URL"),
  livekitApiKey: required("LIVEKIT_API_KEY"),
  livekitApiSecret: required("LIVEKIT_API_SECRET"),
  hubInternalKey: required("HUB_INTERNAL_KEY"),
  hubJwtSecret: required("HUB_JWT_SECRET"),
  sarvamApiKey: required("SARVAM_API_KEY"),
  azureTranslatorKey: required("AZURE_TRANSLATOR_KEY"),
  azureTranslatorRegion: required("AZURE_TRANSLATOR_REGION"),
};
