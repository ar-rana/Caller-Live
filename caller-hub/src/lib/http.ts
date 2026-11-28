import type { ErrorRequestHandler, Request, RequestHandler } from "express";
import * as z from "zod";
import { env } from "./env.js";

/** Thrown by the service; errorHandler turns it into a JSON response. */
export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

/** Only Next knows HUB_INTERNAL_KEY. */
export const requireInternalKey: RequestHandler = (req, res, next) => {
  if (req.get("x-hub-key") !== env.hubInternalKey) return void res.sendStatus(401);
  next();
};

/** Who is calling: Next forwards the verified user id and the participant cookie. */
export const getCaller = (req: Request) => ({
  userId: req.get("x-user-id") || null,
  participantToken: req.get("x-participant-token") || null,
});

/** zod parse that throws a 400 instead of returning safeParse's result. */
export function parse<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new HttpError(400, "invalid_request", z.prettifyError(parsed.error));
  return parsed.data;
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) return void res.status(error.status).json({ error: error.code, message: error.message });
  console.error(error);
  res.status(500).json({ error: "internal", message: "Something went wrong" });
};
