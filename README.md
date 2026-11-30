# Caller Live

**No language left behind.**

Caller Live is a live video-call platform for classes, lectures and webinars where
everyone listens in their own language. A teacher speaks in their own language, one student
reads live subtitles in Hindi, another in Bengali, and each can also hear the voice for what the teacher is saying live translated into their language, while they see the videos of anyone with their camera on.

---

## The problem

India has 22 scheduled languages, but most online classes, workshops and
webinars run in one, usually English or Hindi. If a student doesn't follow that
language well, they fall behind. That isn't about ability: they just can't
follow what is being said. The current fixes are human interpreters (expensive,
and not available for every language pair) or recordings with subtitles added
later (no help during the live class, when questions get asked).

## Our solution

Caller Live adds a live speech pipeline to a normal video call:

1. Each person picks the language they want to listen in when they join.
2. When someone speaks, their audio goes to **Sarvam AI** speech-to-text, which
   handles Indian languages and code-mixed speech well and detects the language
   on its own.
3. Each finished sentence is translated by **Azure AI Translator** into every
   language currently in the call, in a single request.
4. Each listener gets the subtitle in their own language and **hears it spoken**:
   **Sarvam text-to-speech** turns each translated line into a voice, streamed
   live into the call. Listeners who share the speaker's language hear the
   original voice instead.
5. Everything said is saved as a transcript, one section per language in call. The host
   can download it after the call.

The host stays in control with moderation tools: mute one person or everyone,
choose whether participants may unmute, turn off a camera, remove someone, and
appoint up to five sub-hosts to help run large sessions.

## How it supports inclusive education

Inclusive education means every learner can take part, whatever their
background. Language is one of the biggest barriers in Indian classrooms, and
it's often invisible: a first-generation learner from a regional-medium school
can sit in an English lecture and understand very little of it. Caller Live
lets that student follow the class **live in their home language**, ask
questions in it (their words reach others translated), and keep a transcript
to revise from. Live subtitles also help students who are hard of hearing.
The translated voice helps those who find reading fast subtitles difficult. And joining
needs only a link or a 6-digit code, with no account, so the tool doesn't
become a barrier itself.

---

## Features

- Video calls with join link or 6-digit code; guests don't need an account,
  hosts sign in with Google.
- 11 languages for listening and speaking, the ones with a Sarvam voice:
  English, Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi,
  Tamil and Telugu.
- Live speech-to-text (Sarvam Saaras v4, language auto-detected) and
  translation (Azure Translator), sent only to the listeners who need each
  language.
- Same-language listeners hear the speaker's real voice; everyone else hears a
  **translated voice** (Sarvam Bulbul, streamed live) plus subtitles. Each
  line is spoken once per language, shared by everyone listening in it.
- The 6-digit join code and the link can be copied from the call header.
- Host tools: Start/End, a People panel with mute, mute all, allow
  participants to unmute, remove, and add sub-hosts
  (signed-in users only).
- Transcripts per language, downloadable as `.txt` from the dashboard.
- Light and dark theme.

## How it works

```
Browser ──server actions──▶ Next.js (caller-live) ──internal key──▶ caller-hub ──▶ Postgres
   │                                                                    │
   └────────────── audio / video / subtitles ───── LiveKit Cloud ◀──────┤
                                                                        ├──▶ Sarvam STT (per speaker)
                                                                        ├──▶ Azure Translator
                                                                        └──▶ Sarvam TTS (per listener language)
```

- **caller-live** is the Next.js 16 app: pages, Google sign-in (Better Auth),
  dashboard, transcript downloads.
- **caller-hub** is a small Node/Express service that runs live calls and handles all core activities of the application. It joins
  each LiveKit room as participant `hub` (hidden in the UI) and decides who
  receives whose audio. It sends each unmuted speaker's audio to Sarvam,
  translates the text, delivers subtitles, speaks the translation on one voice
  track per listener language (`voice-<lang>`), enforces moderation and writes
  the transcript.
- **LiveKit Cloud** carries the audio, video, translated voices and subtitle messages.

### Tech stack

| Layer            | Technology                                                           |
| ---------------- | -------------------------------------------------------------------- |
| Web app          | Next.js 16 (App Router, Server Actions), React 19, TypeScript        |
| UI               | Tailwind CSS 4, shadcn/ui (Base UI), lucide icons                    |
| Auth             | Better Auth with Google sign-in                                      |
| Database         | PostgreSQL 17, Prisma 7; the hub uses `pg` directly                  |
| Hub              | Node.js 22, Express 5, zod (validation), jose (guest session tokens) |
| Real-time media  | LiveKit Cloud (WebRTC)                                               |
| Speech-to-text   | Sarvam AI Saaras v4, realtime streaming (`sarvamai` SDK)             |
| Translation      | Azure AI Translator (Text Translation v3)                            |
| Translated voice | Sarvam Bulbul v4-flash, streaming text-to-speech (`sarvamai` SDK)    |
| Packaging        | Docker, Docker Compose                                               |

---

## Environment variables

**Docker Compose** uses one file: copy [`.env.example`](.env.example) to `.env`
in the repo root and fill it in. Compose provides the database and the internal
URLs itself.

**Running locally** uses one `.env` per app (.env.example file present in each folder):

#### caller-hub/.env

```
DATABASE_URL=postgresql://root:mypassword@localhost:5433/caller
PORT=4000

LIVEKIT_URL=YourLiveKitURL
LIVEKIT_API_KEY=YourLiveKitAPIKey
LIVEKIT_API_SECRET=YourLiveKitAPISecret

SARVAM_API_KEY=YourSarvamAPIKey

AZURE_TRANSLATOR_KEY=YourAzureTranslatorKey
AZURE_TRANSLATOR_REGION=YourAzureTranslatorRegion

HUB_INTERNAL_KEY=anyRandomSecretString123-Same-as-CallerLive-HUB_INTERNAL_KEY
HUB_JWT_SECRET=anyRandomSecretString123
HUB_HOST=127.0.0.1
```

#### caller-live/.env

```
DATABASE_URL=postgresql://root:mypassword@localhost:5433/caller

BETTER_AUTH_SECRET=YourBetterAuthSecret
BETTER_AUTH_URL=http://localhost:3000

GOOGLE_CLIENT_ID=YourGoogleClientID
GOOGLE_CLIENT_SECRET=YourGoogleClientSecret

HUB_URL=http://localhost:4000
HUB_INTERNAL_KEY=anyRandomSecretString123-Same-as-CallerHub-HUB_INTERNAL_KEY
```

---

## Run with Docker Compose (recommended)

Needs Docker Desktop (or Docker Engine with Compose v2).

```bash
cp .env.example .env        # then fill in the keys
docker compose up --build   # first build takes a few minutes
```

Open **http://localhost:3000** (Preferably on Chrome). Compose starts three containers:

- `postgres`, with data kept in the `pgdata` volume;
- `hub`, which isn't exposed outside the compose network;
- `web` on port 3000, which applies database migrations on startup.

```bash
docker compose logs -f hub   # to watch the hub
docker compose down          # stop docker compose
```

## Run locally (development)

Needs **Node.js 22** and **PostgreSQL 15+**.

```bash
# 1. Database: create an empty one, for example
createdb caller

# 2. Web app
cd caller-live
cp .env.example .env               # fill in all variables
npm install --legacy-peer-deps     # also generates the Prisma client
npm run db:migrate                 # creates the tables
npm run dev                        # http://localhost:3000

# 3. Hub (second terminal)
cd caller-hub
cp .env.example .env               # fill in all variables
npm install
npm run dev                        # http://127.0.0.1:4000 (only Next calls it)
```

---

## Trying it out

1. Open http://localhost:3000, sign in with Google and create a call: a title,
   the language you'll speak, and the maximum number of people.
2. Share the link or 6-digit code. Others join from the home page; they enter
   a name and the language they want to listen in.
3. Press **Start**. Participants wait in a lobby until then.
4. Unmute and speak. Same-language listeners hear you; everyone else hears a
   translated voice and reads subtitles in their language within a few seconds.
5. Open **People** to moderate. To make someone a sub-host they must have
   joined while signed in.
6. Press **End call**. The transcript is under **Recent calls** on the
   dashboard: click the call, then **Download**.

**Tips**

- Use headphones when speaking, so your mic doesn't pick up the call audio by any chance.
- Microphones only work on `localhost` or HTTPS. To test from a phone, use a
  tunnel or a local certificate.
- If the browser shows **"Sound is off"**, click **Turn on sound** (browsers
  block audio until you interact with the page).
