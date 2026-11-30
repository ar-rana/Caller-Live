# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Caller Live ("No language left behind.") is a live-call translation/transcription app. It is at an early scaffold stage: `app/page.tsx` is a placeholder, and most of the code is the shadcn UI primitive library in `components/ui/`. The git repo root is the parent directory (`D:\Projects\Caller-Live`), and the Next.js app lives in this `caller-live/` subdirectory. Run all npm commands from here.

## Commands

**The app is run with Docker Compose** from the repo root: `docker compose up --build` (web on :3000, hub internal, Postgres with migrations applied by the web container on start). It must start with no `.env` and no API keys; anything needing a missing key shows "… key not set" (a toast, or the in-call banner for Sarvam). Never make a key required at startup. Root `.env.example` lists every compose variable.

```bash
npm run dev     # next dev (Turbopack)
npm run build   # next build
npm start       # serve production build
npm run lint    # eslint (flat config: next core-web-vitals + typescript)
npx tsc --noEmit  # type-check (no dedicated script)
npm run db:migrate  # prisma migrate dev (creates + applies a migration)
npm run db:studio   # prisma studio
```

There is no test framework set up yet. `npm install` runs `prisma generate` (postinstall). The generated client in `lib/generated/prisma` is gitignored.

## Database and auth

- **Prisma 7:** the connection URL is in `prisma.config.ts` (loads `.env` via dotenv), not in `schema.prisma`. `lib/prisma.ts` builds the client with the `@prisma/adapter-pg` driver adapter, which Prisma 7 requires. Import the client from `./generated/prisma/client`.
- This Prisma schema owns **all** tables and migrations in the shared Postgres database. `caller-hub` (sibling folder) talks to the same tables with raw `pg`. Table names are plural (`@@map`): `users`, `sessions`, `accounts`, `verifications`.
- **Better Auth** with Google sign-in only:
  - `lib/auth.ts`: server config.
  - `app/api/auth/[...all]/route.ts`: handler.
  - `lib/auth-client.ts`: React client.
  - `lib/session.ts`: `getSession()` / `getUserId()`.

  User ids are Postgres uuids (`generateId: "uuid"`). With `cacheComponents` on, session reads must sit inside `<Suspense>` (see `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md`).
- **Call tables:** `calls` and `call_sub_hosts` use snake_case columns because the hub writes them with raw SQL.
  - The `join_code` unique index is partial (live calls only) and uses the `partialIndexes` preview feature.
  - The 2–25 `max_participants` cap is enforced in caller-hub logic only, not in the database.
- **Language registry:** `lib/languages.json` plus `lib/languages.ts`. Both are copied verbatim into `caller-hub/src/`, so edit both copies together. `code` is the canonical id; Sarvam STT, Sarvam translation and browser speech each have their own code field (Odia: `od-IN` / `or-IN`). The `calls.languages` JSON shape and `initialCallLanguages()` live in `lib/languages.ts` too. `voice: true` marks the 11 languages with a Sarvam TTS voice; only those (`VOICE_LANGUAGES`) are offered in the pickers and accepted by the hub (`Schemas.ts`).
- `better-auth` was installed with `--legacy-peer-deps`, because its optional TanStack Start peer conflicts with shadcn's Babel. Use the same flag if npm complains when reinstalling it.

## caller-hub (sibling folder `../caller-hub`)

This is the live-call authority: Express 5 plus zod (schemas in `src/lib/Schemas.ts`). Run it with `npm run dev` (tsx watch, loads `.env`), and type-check with `npm run typecheck`. By default it listens on `127.0.0.1:4000`. Every route except `/health` needs the `x-hub-key` header.

- **Identity headers from Next:**
  - `x-user-id` is the verified Better Auth id; omit it for guests.
  - `x-participant-token` is the hub-signed JWT that Next keeps in the httpOnly cookie `caller-pt-<callId>`.
- **Next side:** `lib/hub.ts` is the server-only client (adds the headers above). `actions/calls.ts` holds the server actions the UI calls (create, find by code, join, start, change language, end), and `actions/moderator.ts` the moderator ones (mute, mute all, unmute policy, remove, sub-host). Both return `{ error }` instead of throwing. The browser never calls the hub directly.
- **Routes** (`src/calls/routes.ts`): `POST /calls`, `GET /calls/code/:code`, `GET /calls/:id`, `POST /calls/:id/{join,start,language,end}`, and moderation: `POST /calls/:id/{mute-all,unmute-policy}`, `POST /calls/:id/participants/:identity/{mute,remove,subhost}`.
- **Code layout:**
  - `src/calls/service.ts` holds the logic, and `src/calls/moderator.ts` the moderation (host and sub-hosts; a sub-host can't act on the host or another sub-host; sub-hosts are accounts only, max 5). "Allow participants to unmute" removes only the mic from `canPublishSources`; removed identities are blocked in memory.
  - `src/calls/repo.ts` holds the SQL.
  - `src/calls/state.ts` holds the in-memory live-call state.
- **Rebuilding after a restart:** if the hub restarts (`tsx watch` restarts on every save), a live call is rebuilt from Postgres on the next request.
- **Speech and translation providers (`src/core/`):** each folder's `index.ts` holds a provider-neutral interface and exports the provider in use.
  - `core/STT` exports `stt`, currently Sarvam Realtime (Saaras v4, `transcribe`, `language_code: "auto"`). Call `stt.open(handlers)`, then `sendAudio()` with 16 kHz mono PCM16 and finally `close()`. The hub opens one per unmuted stretch (closed on mute or leave). It opens the socket on first audio and batches audio into roughly 100 ms chunks. The hub runs with `--no-experimental-websocket` (Dockerfile CMD and npm scripts): on Node 22+ the Sarvam SDK otherwise picks the built-in WebSocket, which drops the `Api-Subscription-Key` header, so every key is "rejected". Keep that flag.
  - `core/translate` exports `translator`, currently Azure Translator v3, global endpoint, source auto-detected. `translate(text, targets)` takes registry codes and maps them to Azure codes through `translateCode`.
  - `core/TTS` exports `tts`, currently Sarvam Bulbul streaming (WebSocket, `linear16` PCM at 24 kHz; bulbul:v4-flash voices for all 11 languages). Call `tts.open(language, handlers)` (check `tts.supports(language)` first), then `sendText()` + `flush()` per line; audio arrives in `onAudio` as it's synthesized, and `onDone` fires once per flush. The socket opens on the first text and stays open.
  - `lib/sarvam-helper.ts` holds the shared Sarvam client and the credits / key / rate-limit error check used by both Sarvam providers.
  - To switch provider, change the export in `index.ts`.
- **Speech pipeline (`src/calls/speech.ts`):** the room agent subscribes the hub to every mic and passes 16 kHz frames to `onSpeakerAudio`. There's one STT stream per unmuted speaker, held in `call.streams` and closed by the agent's `onMicStopped` on mute or leave. Each final goes four places:
  - the transcript buffer, written to the DB every 5 s and at call end;
  - one translation call for the other languages;
  - `agent.send("subtitle", …)` to each language's listeners only;
  - `speak()` in `src/calls/voices.ts`: one TTS stream and one hub audio track (`voice-<lang>`) per listener language, created on first use and closed when nobody listens in that language, at call end and when the room empties. Same-language listeners hear the real voice, never a TTS voice.

  A user-facing `SttError` goes into the room metadata (`sttIssue`) and is shown as a banner by `components/call/call-room.tsx`. The People sheet with moderator controls is `components/call/participants-panel.tsx`; role, language and the unmute rule are read from LiveKit metadata (`lib/call-metadata.ts`), so changes show up live. Subtitles live in `components/call/subtitles.tsx` (no browser read-aloud any more: the translated voice is call audio). The call header (`ShareCall` in `call-room.tsx`) copies the 6-digit join code and the link.
- **Room agent:** `src/room/agent.ts` joins each LiveKit room as participant `hub` and applies the subscription rule with `updateSubscriptions`. Everyone gets everyone's video; each speaker's audio goes only to listeners with the same language; the hub's `voice-<lang>` tracks go only to listeners in that language. The hub is **not hidden** (LiveKit doesn't tell others about a hidden participant's tracks, so its voices wouldn't play); the UI filters it with `isHub()` from `lib/call-metadata.ts` (tiles, People list). `play()` copies each 20 ms frame with `slice()`: `AudioFrame` hands LiveKit its whole underlying buffer, so a `subarray` view would replay the start of the chunk.
- **Identities:** accounts are `u:<userId>`, guests are `g:<uuid>`. Roles come from `calls.host_id` and `call_sub_hosts`, never from LiveKit metadata.

## This is NOT the Next.js you know

This is Next.js 16.4 / React 19.3. APIs and conventions differ from older versions. **Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code**, and follow its deprecation notices. `AGENTS.md` in this directory is rewritten by `next dev`. Don't delete it.

Notable settings in `next.config.ts` that change runtime behavior:
- `cacheComponents: true`: Cache Components / PPR model. Dynamic data access needs `<Suspense>` boundaries or `"use cache"`. Check the docs before fetching data in components.
- `partialPrefetching: true` and `experimental.agentFeedback: true`.
- Tailwind is processed through a Turbopack loader rule (`@tailwindcss/turbopack` on `*.css`), not PostCSS. There is no `tailwind.config`. Theme tokens are CSS variables in `app/globals.css` (`@theme inline`, with a `.dark` class variant).
- Layouts use the global typed `LayoutProps<"/">` / `PageProps` helpers, which Next generates.

## UI architecture

- `components/ui/` holds shadcn primitives in the **`base-nova` style, built on Base UI (`@base-ui/react`), not Radix**. Primitive APIs follow Base UI (for example, the `render` prop, not `asChild`). Variants use `class-variance-authority`. Add new primitives with the shadcn CLI (`npx shadcn add <name>`), configured by `components.json`. Compose app-level components in `components/`, not in `ui/`.
- `cn()` comes from the `cn` npm package. `lib/utils.ts` just re-exports it, and some primitives import from `"cn"` directly. Either works.
- Code highlighting: `lib/highlighter.tsx` holds a lazily created singleton Shiki core highlighter (JS regex engine, github light/dark themes). Each language is loaded on first use, and only the languages listed in its `languages` map are supported. `hooks/use-highlighted-code.ts` adds streaming support: it tokenizes only newly completed lines by carrying the Shiki grammar state forward, and it re-tokenizes just the trailing partial line on each render. `components/ui/code-block.tsx` is the consumer.
- **Theme:** soft blue and white. The tokens live in `app/globals.css`: `:root` for light mode, `.dark` for a soft navy. `--brand` is the logo ink colour.
  - The theme is switched by our own code, not `next-themes`. `components/theme/theme-script.tsx` sets the `dark` class before first paint (saved choice in localStorage `caller-theme`, else the system setting), and `theme-toggle.tsx` is a light/dark button.
  - The logo is `public/caller-wordmark.png`, a transparent copy of `caller-logo.png`. It's applied as a CSS mask in `components/brand/logo.tsx`, so it takes the `bg-brand` colour in both themes.
- **Routes:** pages live in the `app/(site)` group, which shares `SiteHeader`.
  - `/` is the landing page, with join-by-code.
  - `/login` is Google sign-in and takes a `?next=` return path.
  - `/dashboard` requires sign-in. `proxy.ts` does a quick cookie check, and `requireUser()` does the real check.
  - `/live/[id]` is the pre-join lobby and is open to guests.
  - `/api/hub/health` pings the hub's `/health`. The host's and sub-hosts' call screens call it every 55 s, so Azure Container Apps doesn't scale the apps to zero mid-call.
  - `/api/calls/[id]/transcript[?lang=]` is the host-only `.txt` download. On `/dashboard`, ended calls in Recent calls open a dialog (`components/dashboard/ended-call-item.tsx`) with per-language downloads.
- **Session reads:** anything that reads the session (`getSession`, `requireUser`) must render inside `<Suspense>`, because `cacheComponents` is on.
- **Shared UI:** `LanguagePicker` (`components/language/`) is the single searchable language combobox, used for both the host's speaking language and participants' "Listen in" language.
- The shadcn skill's rules apply: icons inside buttons use `data-icon`, loading buttons are a `Spinner` plus `disabled`, forms are `FieldGroup`/`Field`, and notifications use `toast` from `components/ui/toast`.
- Path alias: `@/*` resolves to this directory's root.
- Prefer Server Components. Add `"use client"` only when needed.

## Agentation (dev-only feedback overlay)

`app/layout.tsx` renders `<Agentation endpoint="http://localhost:4747" />` only when `NODE_ENV === "development"`. Browser annotations reach the agent through the `agentation-mcp` server (`npx -y agentation-mcp server`, port 4747). Use the `agentation_get_all_pending` MCP tool to read the pending annotations: selectors, bounding boxes, comments and source hints.
