import express from "express";
import { env, missingCloudKeys } from "./lib/env.js";
import { errorHandler, requireInternalKey } from "./lib/http.js";
import { callsRouter } from "./calls/routes.js";

const app = express();
app.use(express.json());

// Unauthenticated health check.
app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

// auth middleware, only next app calls this, except health check all are private endpoints
app.use(requireInternalKey);

app.use("/calls", callsRouter);

app.use((_req, res) => {
  res.status(404).json({ error: "not_found", message: "No such endpoint" });
});
app.use(errorHandler);

app.listen(env.port, env.host, () => {
  console.log(`[hub] listening on http://${env.host}:${env.port}`);
  if (missingCloudKeys.length)
    console.warn(`[hub] not set: ${missingCloudKeys.join(", ")}. Calls or subtitles that need them won't work.`);
});
