# Tutor

A physics quiz and student-evaluation platform for one physics tutor and their students.
Next.js 16 on Vercel · Firebase Authentication · Cloud Firestore through the Firebase Admin SDK (server only).

Product requirements: [`PROJECT_CPEC.md`](PROJECT_CPEC.md). Architecture and plan: [`docs/PLAN.md`](docs/PLAN.md).

## Status

Phase 2 (foundation) is in place: landing page, design system, student registration, sign-in, password reset,
server-managed sessions, role checks, Firestore rules, seed and admin-setup scripts, grading and school-year logic
with unit tests. Student profile/calendar/statistics, quizzes, and the admin panel are the next phases.

## How it is put together

- **Identity**: the browser uses the Firebase client SDK only to sign in / sign up / reset passwords
  (`src/lib/client/firebase.ts`, in-memory persistence). It then sends the fresh ID token to
  `/api/auth/session` or `/api/auth/register`, which verify it and set an httpOnly session cookie.
- **Data**: every read and write goes through the Admin SDK on the server (`src/lib/server/`).
  `firestore.rules` deny all browser access. Because the Admin SDK bypasses rules, every page and action
  checks identity and role itself (`studentPage`, `adminPage`, `requireStudent`, `requireAdmin`).
- **Admin**: exactly one — the *verified* owner of `ADMIN_EMAIL`. No role is ever read from the browser.
- **Dates**: school-year decisions use the `Asia/Tbilisi` calendar date (`src/lib/school-year.ts`).
- **Grading**: authoritative, server-side, against immutable quiz versions (`src/lib/grading.ts`).

## Environment

Copy `.env.example` to `.env.local` and fill it in. Never commit `.env.local`.

| Variable | Where | Notes |
| --- | --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | server | The service-account **JSON file contents** (one line) or the file base64-encoded: `base64 -w0 key.json`. Not the service-account email. |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `…_AUTH_DOMAIN`, `…_PROJECT_ID` | browser | Firebase web config; public by design. |
| `ADMIN_EMAIL` | server | The one admin account. |
| `NEXT_PUBLIC_SITE_URL` | both | Used in password-reset and verification links. |
| `CRON_SECRET` | server | Protects the daily job (`/api/cron/daily`). It moves students into the new school year on 1 September (Tbilisi) and deletes quiz pictures no quiz uses. `openssl rand -hex 32`. |

On Vercel, `FIREBASE_SERVICE_ACCOUNT`, `ADMIN_EMAIL` and `CRON_SECRET` go to **Production only**: Preview
deployments then show the "Setup needed" page instead of touching live student data. A second Firebase project
for previews can be added later.

## First-time setup

Requires **Node 24** (`nvm use`; Firebase's auth library fails to load on Node 26).

```bash
npm install
npm run seed          # settings (summer 06-15 → 08-31), quiz counter, draft topic tree
npm run setup-admin   # creates the ADMIN_EMAIL account without a password and marks it verified
```

Then open `/forgot-password`, enter the admin email and choose a password from the email.

Firebase console:
- **Firestore → Rules**: paste `firestore.rules` and publish.
- **Authentication → Settings → Authorized domains**: add the Vercel domain.
- **Authentication → Templates**: optionally set the sender name for verification and reset emails.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run lint` / `npm run typecheck` / `npm test` | ESLint, TypeScript, Vitest unit tests |
| `npm run build` | Production build. Needs ~2 GB of free RAM; on small machines let Vercel build instead. |
| `npm run seed` | Initialise Firestore (idempotent) |
| `npm run sync-curriculum` | Show how topic grades in Firestore differ from `src/data/curriculum.ts`; add `-- --write` to apply |
| `npm run setup-admin` | Prepare the admin account (idempotent) |

## Deployment

Vercel project connected to this GitHub repository; pushes to `main` deploy to production.
`vercel.json` runs functions in **Frankfurt (`fra1`)**, next to Firestore in `europe-west3`, and schedules
the daily job at 20:15 UTC (00:15 in Tbilisi).
