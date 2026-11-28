import { Router } from "express";
import { getCaller, parse } from "../lib/http.js";
import {
  CallId,
  ChangeLanguageReq,
  JoinCallReq,
  JoinCode,
  NewCallReq,
} from "../lib/Schemas.js";
import * as service from "./service.js";

export const callsRouter = Router();

// Create a call. Host must be signed in.
callsRouter.post("/", async (req, res) => {
  const { userId } = getCaller(req);
  const body = parse(NewCallReq, req.body);
  res.status(201).json(await service.createCall(userId, body));
});

// 6-digit code -> call id (live calls only). for finding Live Call By Code
callsRouter.get("/code/:code", async (req, res) => {
  const code = parse(JoinCode, req.params.code);
  res.json(await service.resolveJoinCode(code));
});

// Public info for the lobby: title, from liceCalls map which stores the WebRTC connections as well
// data that postgres cannot keep
callsRouter.get("/:id", async (req, res) => {
  const callId = parse(CallId, req.params.id);
  res.json(await service.getPublicInfo(callId));
});

// Join (host, sub-host or guest). Returns LiveKit + participant tokens.
callsRouter.post("/:id/join", async (req, res) => {
  const callId = parse(CallId, req.params.id);
  const body = parse(JoinCallReq, req.body);
  res.json(await service.joinCall(callId, getCaller(req), body));
});

// Host pressed Start.
callsRouter.post("/:id/start", async (req, res) => {
  const callId = parse(CallId, req.params.id);
  res.json(await service.startCall(callId, getCaller(req).userId));
});

// Change own language mid-call.
callsRouter.post("/:id/language", async (req, res) => {
  const callId = parse(CallId, req.params.id);
  const { language } = parse(ChangeLanguageReq, req.body);
  res.json(await service.changeLanguage(callId, getCaller(req), language));
});

// Host ends the call for everyone.
callsRouter.post("/:id/end", async (req, res) => {
  const callId = parse(CallId, req.params.id);
  res.json(await service.endCall(callId, getCaller(req).userId));
});
