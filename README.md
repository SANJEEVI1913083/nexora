# NEXORA

**Your AI Behavioral Operating System** — version 0.1 · Owner: Sanvi · Created 14 May 2026

NEXORA is a production-oriented [Next.js 14](https://nextjs.org/) (App Router) application that combines Firebase Authentication and Firestore, offline caching with Dexie, programmatic Web Audio cues, and server-proxied AI (Groq **llama-3.1-70b-versatile** with **Gemini 1.5 Flash** fallback on Groq `429` / `5xx`).

## Requirements

- Node.js **18.18+**
- npm (or compatible package manager)
- Firebase project (Auth + Firestore)
- Groq API key (server)
- Google Gemini API key (server fallback)
- **Firebase Admin** service account JSON (server) for verifying ID tokens and writing `ai_usage`

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Unauthenticated users are redirected to `/login` (middleware checks the `nexora_uid` cookie, which is set alongside `localStorage` when a Firebase session is established).

```bash
npm run build
npm start
```

## Environment variables

Create **`.env.local`** in the project root (never commit secrets):

### Public (browser) — Firebase web app

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase Web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Storage bucket (required by config) |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Messaging sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | App ID |

### Server only (no `NEXT_PUBLIC_` prefix)

| Variable | Purpose |
|----------|---------|
| `GROQ_API_KEY` | Groq OpenAI-compatible Chat Completions |
| `GEMINI_API_KEY` | Google Generative AI (fallback) |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | **Single-line JSON string** of the Firebase service account used by API routes (`/api/groq`, `/api/gemini`, `/api/ai-usage`) to verify Firebase ID tokens and manage `users/{uid}/ai_usage` |

**Tip:** To stringify a downloaded service account JSON for `FIREBASE_SERVICE_ACCOUNT_JSON`, use a single line (no line breaks) or base64-encode and decode in code — this project expects valid JSON text in the env var.

## Firestore security rules

Deploy **`firestore.rules`** to your Firebase project:

```bash
firebase deploy --only firestore:rules
```

`ai_usage` is **read-only** from the client; writes are performed by trusted server code using the Admin SDK.

## Architecture (high level)

| Area | Notes |
|------|--------|
| **Auth** | Firebase Auth (Google + email/password). Session cookie `nexora_uid` for middleware route gating. |
| **Data** | Firestore under `users/{uid}/…` (profile, blocks, daily_logs, block_logs, chat_journal, settings, reports). |
| **Offline** | Dexie (`src/lib/db.ts`) caches profile, blocks, daily logs, block logs, and chat for resilience. |
| **AI** | Client calls `/api/groq` with `Authorization: Bearer <Firebase ID token>`. Server verifies token, enforces hourly usage caps, sanitizes prompts, calls Groq, falls back to Gemini on `429`/`5xx`. |
| **UI** | Tailwind CSS v3, Framer Motion, Lucide, WCAG-oriented tokens in `globals.css`. |

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve production build |
| `npm run lint` | ESLint (Next.js + TypeScript) |
| `npm run format` | Prettier write |

## Deployment (Vercel)

1. Set all environment variables in the Vercel project dashboard (including `FIREBASE_SERVICE_ACCOUNT_JSON` as a secret).
2. Target region **Mumbai (`bom1`)** in project settings if low latency to India is required.
3. Deploy Firestore rules from your machine or CI using the Firebase CLI.

## License & attribution

Proprietary to the project owner unless otherwise stated. **Lucide React** icons are MIT licensed.

## Support

If `npm run build` fails, paste the full terminal output (including TypeScript and ESLint sections) into your editor AI chat for a targeted fix.
