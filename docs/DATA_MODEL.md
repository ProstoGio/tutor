# Tutor data model

Everything lives in Cloud Firestore (project `tutor-50099`). The browser never reads or writes
Firestore directly: `firestore.rules` denies all client access, and every read and write goes through
the server (`src/lib/server/*`) with the Firebase Admin SDK, after the session and the admin check.
Sign-in accounts and passwords live in Firebase Authentication, never in Firestore.

Dates that decide school years are Tbilisi calendar days (`"YYYY-MM-DD"`); school years are named
`"2026-2027"` and run 1 September → 31 August (`src/lib/school-year.ts`).

## Students

| Path | What it holds | Who sees it |
|---|---|---|
| `users/{uid}` | `role: "student"`, `name`, `surname`, `email`, `grade` (7–12), `status`, `joinedYearId`, `currentYearId`, `schedule[]` (weekday, start, end), `createdAt`, `rolledOverAt?` | the student (own), admins |
| `users/{uid}/private/contact` | `dateOfBirth`, `phone` | the student (own), admins; never in lists |
| `users/{uid}/private/tutor` | `firstLessonOn`, `yearStarts{yearId: day}`, `notes` | admins only |
| `users/{uid}/years/{yearId}` | `grade` the student was in that school year, `startedAt` | the student, admins |
| `users/{uid}/years/{yearId}/activity/{attemptId}` | one summary per finished attempt: quiz name (`quizName`; older ones have `quizNumber`), topic, `day`, `submittedAt`, `status` (`graded` / `awaiting-review`), counts of correct / incorrect / unanswered / pending, points, `scorePct`, `timeSpentSec` | the student, admins |
| `users/{uid}/quizStatus/{quizId}` | `state` (`in_progress` / `completed`), `attemptId`, `deadline`, `resetCount`, `scorePct` | server only (drives the quiz cards) |

`status` is `active`, `awaiting-12-decision` (11th grader after 1 September who hasn't been confirmed
for 12th grade), `not-continuing` (stays in 11th), or `graduated` (finished 12th; keeps the history,
starts no new quizzes, hidden in the admin roster unless the "Graduated" filter is picked).

Calendar, statistics and the year switcher are all built from the `activity` documents of the chosen
year, so a past year is never rewritten when a new one starts.

## Quizzes

| Path | What it holds |
|---|---|
| `quizzes/{quizId}` | summary for lists (no answers): `name` (quizzes made before names have `number` and show as "ქვიზი N5"), `status` (`draft` / `published` / `archived`), `currentVersion`, grade, topic and subtopics, `durationMin`, `questionCount`, `totalPoints`, `unpublishedChanges`, `attemptCount`, timestamps |
| `quizzes/{quizId}/private/draft` | the editor's working copy, answers included |
| `quizzes/{quizId}/versions/{n}` | immutable published version: questions with answers and marking rules |
| `quizOrders/{hash}` | the admin's drag order for one filter: `{ grade \| null, topicId \| null, subtopicIds, ids }`. Quizzes not in `ids` (newer) show first. Students get their grade's orders, falling back to the all-grades one |
| `quizNumbers/{n}`, `counters/quizNumber` | legacy from numbered quizzes; no longer written. A deleted old quiz frees its `quizNumbers` doc |
| `questionImages/{imageId}` | a question's picture (bytes, type, size, `uploadedBy`, `uploadedAt`); served by `/api/images/{id}` |
| `topics/{id}`, `subtopics/{id}` | physics topics and subtopics with the grades they belong to |

Publishing creates a new version; attempts point at the version they were started on, so editing a
quiz never changes a result already given. `attemptCount` goes up when an attempt starts and is
recounted from `quizAttempts` when a student is removed or the quiz is opened in the editor. A quiz
with real attempts can only be archived; one without can be deleted with its versions, draft, old number reservation
and pictures.

## Attempts

`quizAttempts/{quizId}_{uid}_{round}`: `uid`, `quizId`, `quizNumber`, `version`, `grade`, `round`,
`order` (this student's shuffled question order), `status` (`in_progress` / `submitted`), `answers`,
`startedAt`, `deadline` (server clock), and once submitted `results`, the counts, `scorePct`,
`endedBy` (`submitted` / `time-up`), `day`, `yearId`, plus marks and comments for hand-marked answers
and `reopenedAt/By/Reason` when an admin reopened it. Students see only their own totals, never the
per-question answers; admins see everything.

Submitting is one transaction: the attempt, `quizStatus`, the year record and the activity summary
are written together, so they never disagree.

## Admins and settings

| Path | What it holds |
|---|---|
| `admins/{uid}` | added admins: `email`, `grantedBy`, `grantedAt` (the main admin is the `ADMIN_EMAIL` setting, not a document) |
| `adminSettings/main` | `{ revoked }`: `true` once another admin removed the main admin's access |
| `appSettings/global` | summer break (`summerStart`, `summerEnd`) and second-semester start, as `"MM-DD"` |
| `gradeTransitionRequests/{uid}_{yearId}` | an 11th grader's answer: `state` `pending` → `approved` / `declined` by an admin, or `not-continuing`; `name`, `surname`, `decidedBy`, `decidedAt` |
| `adminAuditLogs/{id}` | `action`, `actor`, `target`, `before`, `after`, `at` for every sensitive change: removals, admin changes, grade moves, resets, marks, settings, quiz deletes |

Pending `gradeTransitionRequests` are the admin overview's "Requests" card (the notification area).

## Scheduled work

Vercel Cron calls `GET /api/cron/daily` at 20:15 UTC (00:15 Tbilisi) with `Authorization: Bearer
$CRON_SECRET`. It:

1. moves every student whose `currentYearId` is behind into the current school year (7–10 up a
   grade, 11 asked about 12th grade, 12 graduates); a student who opens the site first is moved on
   that visit instead, and a transaction makes sure it happens once;
2. deletes `questionImages` no quiz draft or version uses, if older than 24 hours.

## Deleting

- **Student:** sign-in account, `users/{uid}` and everything under it, and their `quizAttempts`; the
  quizzes they took are recounted. An audit entry stays.
- **Quiz:** only without attempts (otherwise archive): versions, draft, pictures (and an old quiz's number reservation).
- **Picture:** with its quiz, when taken out of a draft that was never published, or by the daily
  job when nothing uses it.
