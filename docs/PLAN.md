# Tutor — Architecture & Implementation Plan (Phase 1)

Status: **draft for approval**. Nothing has been built yet. The repository holds only the spec
(`PROJECT_CPEC.md` — note the filename typo; CLAUDE.md refers to `PROJECT_SPEC.md`), two Firebase
config notes, and `CLAUDE.md`.

---

## 1. What was inspected

| Source | Finding |
|---|---|
| This repo | Empty apart from spec + config notes. Firebase project `tutor-50099`, Email/Password enabled, Firestore created in production mode. **No service-account key, no Firestore location recorded.** |
| Mirabelle (`DaV11Taa/mirabelle`, HEAD, read in full where relevant) | Next.js 16.4 (`cacheComponents`), React 19.3, TypeScript 6, `firebase` 13 (browser sign-in only, `inMemoryPersistence`), `firebase-admin` 14 (all data), zod 4, Vitest 5 (unit + jsdom component projects, in-memory fake Firestore), Playwright + axe, Node **24.x** pinned (Firebase auth lib fails to load on Node 26), `vercel.json` → `fra1` next to Firestore `europe-west3`. |
| Local machine | Node **v26.11.1**, npm 11.20 → we need Node 24 locally too (nvm/fnm) to match Vercel and avoid the known Firebase/Node 26 failure. |

### Mirabelle patterns reused (adapted, not copied)
- `src/lib/server/firebase.ts`: lazy Admin app from `FIREBASE_SERVICE_ACCOUNT` (raw JSON or base64), `ignoreUndefinedProperties`, IPv4-first DNS, lazily imported `firebase-admin/auth`.
- `src/lib/client/firebase.ts`: browser Firebase used **only** to sign in / sign up / reset password; in-memory persistence; the real session is a cookie.
- `/api/auth/session` route: same-origin check (CSRF), `verifyIdToken(token, true)`, reject tokens whose `auth_time` is older than 5 min, `createSessionCookie`, `httpOnly` + `Secure` + `SameSite=Lax`; `DELETE` clears the cookie **and** revokes refresh tokens.
- `getX()/requireX()` session helpers calling `verifySessionCookie(value, true)` (revocation check) on every protected render and action; `connection()` before reading cookies so pages render per request.
- `guarded()` wrapper for Server Actions: auth check → zod validation (shared schema with the browser) → Firestore write → typed `ActionResult`.
- `firestore.rules` deny all; Admin SDK only.
- Security headers + CSP (report-only first), `noindex` on app routes.
- Scripts run with `tsx --env-file-if-exists=.env.local`; admin provisioning prints a password-reset link instead of setting a password.
- Testing: Vitest unit (fake Firestore) + component (jsdom) + Playwright e2e with axe on desktop and phone.

### Mirabelle specifics NOT reused
Bakery data model, Cloudinary, i18n dictionaries, `[lang]` routing, page caching/`updateTag` peers (Tutor pages are per-user and dynamic), review rate-limit (we reuse the idea for sign-up/attempt throttling only).

---

## 2. Stack

Next.js 16 (App Router, Server Components, Server Actions) · TypeScript · React 19 · `firebase` (client auth) · `firebase-admin` · zod · `motion` (`motion/react`) for interaction-driven animation · plain CSS with design tokens + CSS Modules (Mirabelle uses plain CSS; no Tailwind/UI kit, so the design is ours) · hand-built SVG charts (small, themeable, accessible) · Vitest · Playwright + `@axe-core/playwright` · Vercel.

Exact versions are pinned at install time after reading `node_modules/next/dist/docs/` per `AGENTS.md`.

---

## 3. Roles, auth & sessions

- **Student**: self-registers (email, name, surname, grade 7–12, password, DOB, phone). Firebase Auth holds the password.
- **Admin**: exactly one account, `ADMIN_EMAIL` (server env). Admin status = *verified* session whose `email` equals `ADMIN_EMAIL` **and** `email_verified === true`. No role field is ever accepted from the browser. Provisioned with `npm run setup-admin` (creates the Auth user without a password, prints a reset link). No hardcoded password.
- **Sign-up flow** (Server Action, idempotent):
  1. Browser validates with the shared zod schema, calls `createUserWithEmailAndPassword`.
  2. Browser posts the fresh ID token + profile fields to `registerStudent`.
  3. Server verifies the token, re-validates, and in one transaction creates `users/{uid}`, `users/{uid}/private/contact`, and the current `users/{uid}/years/{yearId}`. Doc-exists check makes retries safe.
  4. If step 3 fails, the server deletes the just-created Auth user (compensation). A profile-less signed-in user is also caught on next login and sent to a "finish registration" form — never left dangling.
  5. Verification email sent; password reset via Firebase.
- **Session**: `tutor_session`, httpOnly, Secure (prod), SameSite=Lax, 7 days (Firebase max is 14). Every protected page/action: `verifySessionCookie(…, true)` → load profile → role check. Logout revokes refresh tokens (all devices on explicit "sign out everywhere"; normal logout clears this device).
- **Routing**: `/` landing · `/login` · `/register` · `/app` → redirects by role · `/app/profile`, `/app/quizzes`, `/app/quizzes/[quizId]` (student: start, take, results and review) · `/admin/*` (admin). `proxy`/middleware only does a cheap cookie-presence redirect; the real check is server-side in each layout and action.

---

## 4. Firestore data model

All access via Admin SDK. Timestamps are Firestore `Timestamp`; calendar days are `YYYY-MM-DD` strings in **Asia/Tbilisi**. School year id `2026-2027` = Sep 1 2026 → Aug 31 2027.

```
appSettings/global              { summer: {start:"06-15", end:"08-31"}, semesterBreak: "01-01",
                                  currentSchoolYear: "2026-2027", lastRolloverAt }
counters/quizNumber             { next }                       // global quiz number allocator

users/{uid}                     { role:"student", name, surname, email, grade, status:"active"|"paused-at-11"|"graduated",
                                  createdAt, currentYearId, pendingTransitionId? }
users/{uid}/private/contact     { dateOfBirth, phone }         // student sees own; never in lists
users/{uid}/years/{yearId}      { grade, startedAt, stats: { completed, correct, incorrect, pending,
                                  pointsEarned, pointsPossible, scoreSum, bestScore, timeSpentSec, activeDays } }
users/{uid}/years/{yearId}/activity/{attemptId}  { quizId, quizNumber, topicName, subtopicNames[], day (YYYY-MM-DD, Tbilisi),
                                  submittedAt, status:"graded"|"awaiting-review", endedBy:"submitted"|"time-up",
                                  questionCount, correct, incorrect, unanswered, pending, pointsAwarded, pointsPossible,
                                  scorePct|null, timeSpentSec }   // one per finished attempt; calendar, list and stats derive from these
users/{uid}/quizStatus/{quizId} { state:"available"|"in_progress"|"completed", attemptId, deadline?, resetCount, lastAttemptId?, reopenedAt?, reopenedBy? }

studentsPrivate/{uid}           { notes, schedule[], startedWithTutorOn, updatedAt, updatedBy }  // admin only

topics/{topicId}                { name, grades:[7..12], order, archived }
subtopics/{subtopicId}          { topicId, name, grades:[..], order, archived }

quizzes/{quizId}                { number, grade, topicId, subtopicIds[], durationMin, status:"draft"|"published"|"archived",
                                  currentVersion, questionCount, totalPoints, createdAt, updatedAt }
quizzes/{quizId}/versions/{v}   { immutable: questions[] incl. answer keys, durationMin, topic/subtopic names snapshot }

quizAttempts/{quizId}_{uid}_{round}   { uid, quizId, quizNumber, version, grade, round, startedAt, deadline (server clock),
                                  status:"in_progress"|"submitted", answers{qid: value}, updatedAt,
                                  after submit: submittedAt, endedBy:"submitted"|"time-up", results{qid}, correct, incorrect,
                                  unanswered, pending, pointsAwarded, pointsPossible, scorePct|null, timeSpentSec, day, yearId }
                                  // round = resets so far + 1, so a double start can only create one attempt (src/lib/attempts.ts)

gradeTransitionRequests/{id}    { uid, fromGrade:11, toGrade:12, yearId, status:"pending"|"approved"|"declined", decidedBy, decidedAt }
adminNotifications/{id}         { type, refPath, title, read:false, createdAt }
adminAuditLogs/{id}             { action, actor, target, before, after, at }
```

Why this shape
- **Quiz versions are immutable**; attempts reference `{quizId, version}`, so editing a quiz after attempts never rewrites history. Answer keys live only in versions and are never sent to a student before submission (the server projects questions without keys).
- **Per-attempt activity docs** under each school year (implemented in phase 2): one read gives the calendar, the activity list and the statistics, ordered by `submittedAt` with no composite index; the profile computes every number from them (`src/lib/activity.ts`), so they can never disagree; **per-year stats** docs are updated in the same transaction as submission, so stats are always derived from server-graded records (and can be fully recomputed by a script).
- **Quiz numbers are globally unique** (transactional counter; admin may pick a number, uniqueness enforced). That matches the spec example (a student sees N1, N5, N12…).
- **Reset** sets `quizStatus` back to `available`, keeps every attempt, writes an audit log. Stats keep counting past attempts (they happened); the latest attempt is what the quiz card shows.

---

## 5. Core flows (server-authoritative)

**Start quiz** → transaction: check grade match + published + `quizStatus` not completed/in progress → create attempt with `deadline = now + duration` (server clock) → status `in_progress`. Re-opening returns the same attempt; remaining time = `deadline − serverNow`, the client just renders it.

**Autosave** answers (debounced Server Action; rejected after deadline + 5 s grace).

**Submit** (idempotency key = attemptId; transaction): if already submitted, return existing result → grade with the stored version (single/multi exact; short answer normalised — trim, collapse spaces, case-fold, unicode minus, decimal comma — plus numeric tolerance abs/rel per question; long answer → `pending`) → write attempt result, `quizStatus=completed`, increment year stats, write the activity doc. One transaction ⇒ completing → saving → scoring → stats → activity → calendar are never out of sync.

**Expired attempts** finalised lazily on any read and by the daily cron sweep.

**Manual review** of long answers (built): `/admin/marking` lists attempts with `pending > 0`; `/admin/attempts/[attemptId]` shows answers, keys and marking notes. Saving marks (whole points 0..max, optional comment) recounts the attempt via `summarize()`, rewrites its activity doc (status `graded` once nothing is pending) and the quiz badge's `scorePct`, all in one transaction with an `attempt.mark` audit log. Some-but-not-all points ⇒ status `partial` ("Partly correct"). Re-marking is allowed.

**Reopen** (built): from the same attempt page; only the student's current completed attempt can reopen. Sets `quizStatus` to `available`, `resetCount+1` (so the next attempt id is `…_{round+1}`), stamps `reopenedAt/By/Reason` on the old attempt, audit log `quiz.reopen`. Nothing is deleted.

**School-year rollover** (Vercel Cron daily at 00:15 Tbilisi + lazy check on every login; idempotent via `appSettings.currentSchoolYear`): new `years/{yearId}` per student, grade +1 for 7–10, 11 → `paused-at-11` (student is asked on return: continue to 12? yes → request + admin notification; no → stays 11, not promoted), 12 → `graduated`. Previous years untouched.

**Rating** (spec: must be defined if used): *Rating = points earned in the selected school year* (sum of awarded points across graded attempts; each question's points set by admin, default 1). Shown next to accuracy and average score. Simple, explicit, recomputable. Can be swapped for something richer later.

**Calendar**: Sep 1 → Aug 31 columns of weeks, divider between semesters (default Jan 1, configurable), summer range from settings rendered disabled/grey. Intensity: 0 none · 1 light · 2 medium · 3+ dark. Active days are buttons (tooltip with date + "N activities"; click → that day's attempts below); inactive days are non-interactive, tooltip "No activity". Keyboard: arrow-key roving focus across the grid.

---

## 6. Design direction (frontend-design · ui-ux-pro-max · motion · web-design-guidelines)

Subject: practice and measurement in school physics, ages ~13–18, used daily on phones and laptops.

**Concept — "lab notebook".** Graph-paper geometry, measured spacing, the typeface of physics journals for questions and headlines, and green reserved strictly for *activity* so the calendar reads instantly.

| Token | Hex | Role |
|---|---|---|
| Paper | `#F5F7FA` | app background (cool, not cream) |
| Ink | `#17202F` | text, primary surfaces in dark areas |
| Graphite | `#566173` | secondary text (≥ 4.5:1 on Paper) |
| Rule | `#D9DEE7` | borders, grid lines |
| Prussian | `#1F4E8C` | primary actions, links, focus ring |
| Amber | `#B86E00` | in-progress attempts & timers |
| Activity 1–3 | `#BFE5C8` `#5FB97A` `#237447` | calendar intensity only (+ correct states) |
| Signal red | `#B42318` | incorrect, destructive |

Type: **STIX Two Text** (math-native serif used in physics publishing) for headlines and quiz question text — formulas, subscripts and Greek letters render properly; **IBM Plex Sans** for UI; tabular numerals for timers and stats. Georgian-script fallback: Noto Sans Georgian (topic names may be Georgian).

Layout: left-aligned, asymmetric. Radius hierarchy (4 px chips → 8 px controls → 12 px panels), hairline borders instead of stacked shadows.

Landing hero — the one bold moment: a projectile traced on graph paper whose landing points light up squares of an activity calendar beneath it — "practice becomes progress", drawn once on load (static under `prefers-reduced-motion`). Then: how it works (a real 3-step sequence, so numbering is justified), previews of profile / calendar / quiz UI built from the real components with clearly example data (no fake DB records), features, footer.

Motion (`motion/react`, restrained): modal/sheet open-close, question-to-question slide, timer warning pulse under 60 s, results count-up, calendar day selection. No scroll-reveal on every section. All honour reduced motion.

Quality floor (web-design-guidelines + ui-ux-pro-max checklist): visible focus, 44 px touch targets, labels on every field and inline errors, `aria-live` timer/announcements, no emoji icons (Lucide SVG), contrast ≥ 4.5:1, mobile 375 → desktop 1440 without horizontal scroll, every control functional or disabled.

Shells: student — sidebar on desktop / bottom bar on mobile (Profile, Quizset). Admin — sidebar (Overview & notifications, Quizzes, Students, Topics, Reviews, Settings) + bottom-right **+** FAB → Google-Forms-style builder (config rail left, stacked question cards right, a new empty card appears after the last one is filled).

---

## 7. Phases & deliverables

1. **Foundation** — scaffold Next 16/TS (Node 24), tokens + base components (button, field, select, dialog, confirm, toast, empty/loading/error states, table, page header, stat card), Firebase client/admin, session route, `requireStudent/requireAdmin`, zod schemas, `.env.example`, `firestore.rules`, seed + `setup-admin` scripts, `vercel.json`, CI scripts.
2. **Auth & profile** — landing, register, login, verify-email banner, password reset, logout, role redirect, profile-recovery path.
3. **Admin content** — topics/subtopics manager, quiz builder with versioning & publish, quiz list (edit/archive/delete-draft).
4. **Student quizzing** — quizset (grade-scoped, topic → multi-subtopic filter, status badges, in-progress timer), detail modal, attempt page (timer, nav, autosave, resume), submit + results, completed-attempt review.
5. **Profile analytics** — year switcher, calendar, day drill-down, stats + charts, rating.
6. **Admin operations** — students list & profile, private info, schedule, start date, resets (audited), long-answer review, transition requests, notifications, summer/semester settings.
7. **School-year automation** — rollover logic + cron route (secret-protected) + tests with a mocked clock.
8. **Testing** — unit (grading, normalisation, tolerance, school-year date math, rollover, authZ for every action), integration against the **Firebase Emulator** (transactions, idempotent submit), Playwright e2e (student & admin journeys, resume after reload, mobile) + axe.
9. **Deploy** — GitHub repo, Vercel project, env vars per environment, authorized domains, production smoke test with a real student account and the admin account. Reported honestly.

---

## 8. What I need from you

| # | Item | Why / how |
|---|---|---|
| 1 | **Service-account key** | Firebase console → Project settings → Service accounts → Generate new private key. Put it into `.env.local` as `FIREBASE_SERVICE_ACCOUNT=` yourself (one line or base64). Please don't paste it into chat. |
| 2 | **Firestore location** | Firestore → Settings shows it (e.g. `eur3`, `europe-west3`). Picks the Vercel region (`fra1` for Frankfurt/eur3). |
| 3 | **Admin email** | Value for `ADMIN_EMAIL`. |
| 4 | **GitHub** | Repo name/owner, and whether I may create it with `gh` (I'll check `gh auth status`). |
| 5 | **Vercel** | Which team/account to deploy under (the Vercel connector is available). |
| 6 | **Preview deployments** | Recommended: a second Firebase project (`tutor-preview`) for Preview env; until then Preview gets no service account and shows a "not configured" page — never production data. |
| 7 | **Node 24 locally** | `nvm install 24` (or fnm). Node 26 breaks Firebase's auth library per Mirabelle's notes. |
| 8 | **Curriculum** | I'll seed a draft 7–12 topic/subtopic tree from the Georgian physics curriculum; please review it — it's editable in the admin panel anyway. |

Housekeeping: `firebase details.txt` / `web configuration.txt` will be moved into `.env.local` and git-ignored (the web API key is not secret, but there's no reason to commit it).

## 9. Ambiguities and proposed resolutions

1. **One or many main topics per quiz** — builder says "Main topic", details say "Main topics". Proposal: one main topic, many subtopics.
2. **Quiz number uniqueness** — proposal: globally unique, admin-chosen or auto-assigned.
3. **Rating** — proposal in §5 (points earned per school year).
4. **Semester split date** — proposal: Jan 1 default, admin-configurable.
5. **Student declines 12th grade** — stays grade 11 (not promoted), status `paused-at-11`, keeps history and access to grade-11 quizzes; admin can change later.
6. **After 12th grade** — status `graduated`: read-only profile/history, no new quizzes.
7. **Email verification** — proposal: non-blocking banner (students can quiz immediately); admin must be verified.
8. **Language** — spec is English; UI in English with strings centralised so Georgian can be added later. Tell me if Georgian is needed now.
9. **Reset & statistics** — past attempts still count toward stats (they happened); the quiz becomes attemptable again.
10. **Grade chosen at sign-up** — student-declared; admin can correct it (audited). Students can't change it themselves.
