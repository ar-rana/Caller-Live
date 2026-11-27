# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Caller Live ("No language left behind.") is a live-call translation/transcription app. It is at an early scaffold stage: `app/page.tsx` is a placeholder, and most of the code is the shadcn UI primitive library in `components/ui/`. The git repo root is the parent directory (`D:\Projects\Caller-Live`), and the Next.js app lives in this `caller-live/` subdirectory. Run all npm commands from here.

## Commands

```bash
npm run dev     # next dev (Turbopack)
npm run build   # next build
npm start       # serve production build
npm run lint    # eslint (flat config: next core-web-vitals + typescript)
npx tsc --noEmit  # type-check (no dedicated script)
```

There is no test framework set up yet.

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
- Path alias: `@/*` resolves to this directory's root.
- Prefer Server Components. Add `"use client"` only when needed.

## Agentation (dev-only feedback overlay)

`app/layout.tsx` renders `<Agentation endpoint="http://localhost:4747" />` only when `NODE_ENV === "development"`. Browser annotations reach the agent through the `agentation-mcp` server (`npx -y agentation-mcp server`, port 4747). Use the `agentation_get_all_pending` MCP tool to read the pending annotations: selectors, bounding boxes, comments and source hints.
