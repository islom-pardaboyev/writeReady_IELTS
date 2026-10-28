# WriteReady IELTS: Background Schema (Firestore)

Status: 2026-10-25. Reconstructed from `firestore.rules`, `README.md` and the notes in `DESIGN.md`. **Field lists are the ones the rules and docs name. Confirm each against the code before writing a migration or a new query** (search the `src/firebase/` and `api/_lib/` folders for the collection name).

Companion documents: [TRD](02-technical-requirements.md) (section 6), [App flow](03-app-flow.md).

---

## 1. Conventions

- One Firebase project for production and local development. Local writes change the live site.
- Documents are keyed by Firebase uid, a generated id, or a readable key (for example a day `2026-09-28`, or a code).
- Times are Firestore timestamps (`createdAt`, `requestedAt`, `checkedAt`); days inside maps use local `YYYY-MM-DD`.
- Money is in whole **UZS** (`*UZS` suffix). Never store money as a float.
- Access column: **Browser** = the client SDK, allowed by `firestore.rules` (the rule is named); **Server** = written or read only by `api/` with the Admin SDK, which skips rules; **Nobody** = no rule, server-only by design.

## 2. Who can do what (summary)

| Role | Reads | Writes |
|------|-------|--------|
| Student | Own user, own reports, own notifications, own activity and drafts, public content, teachers list, own human reviews | Own profile (limited), notifications (likes, reads), activity, drafts, blog likes and comments (limited), human reviews (create with payment) |
| Center (staff) | Its own centre, its students' profiles and rows under the centre | Nothing directly; all changes go through `api/center-student.ts` and `api/center-invite` |
| Teacher (staff) | Reviews assigned to them; teachers list | Uploads feedback on their assigned reviews |
| Admin (staff) | Everything | Everything |
| Anyone | Public announcements; published blog posts; blog likes and comments (read) | Nothing |
| Server (Admin SDK) | Everything | Everything |

## 3. Collections

### 3.1 Users and accounts

#### `users/{uid}`
Access: Browser read own or the centre of the student; create own (free plan only); update own (notification, or balance decrease with `lastReviewId`). Server writes plan changes and centre fields.

| Field | Type | Notes |
|-------|------|-------|
| `email` | string | Confirmed for code and centre students |
| `plan` | string | `free`, `basic`, `standard`, `premium`, `lifetime` (legacy `pro` may exist) |
| `subscriptionExpiresAt` | timestamp or null | Null on sign-up |
| `createdAt` | timestamp | |
| `notification` | map | Welcome message state (student can clear it) |
| `balanceUZS` | number ≥ 0 | Only goes down from the browser |
| `lastReviewId` | string | Set with a balance decrease; ties one payment to one review |
| `centerId` | string | Present for centre students |
| `centerJoinedAt` | timestamp | Set when a student joins by invite link (new) |
| `displayName`, `photoURL` | string | Name and picture (Google picture or none) |

#### `teachers/{teacherId}`
Access: Browser read for any signed-in user (students pick a teacher). Admin writes.

| Field | Type | Notes |
|-------|------|-------|
| `name` | string | |
| `active` | boolean | Inactive teachers cannot receive reviews (`!= false` check) |
| `languages`, `bio` | string / array | Shown to students |

No login or password fields here. Old ones are cleaned up by the admin Teachers screen.

#### `teacherAuth/{teacherId}`
Access: **Nobody**. Holds the teacher's login. Read by `api/staff-login.ts` only.

### 3.2 Writing and reports

#### `task1_reports/{id}` and `task2_reports/{id}`
Access: Browser read when signed in. Prompt bank.

Fields: question text, task type, slug (used for `/questions/...`), status, source. Chart data lives separately.

#### `task1_images/{id}`
Access: Browser read when signed in (a teacher fetches it for the Word file).

One document per Task 1 prompt, holding the chart image. Kept apart so the prompt list does not load every chart.

#### `feedback_reports/{id}`
Access: Browser read if the student is the owner (`uid == request.auth.uid`). Written by `api/feedback.ts` only.

| Field | Type | Notes |
|-------|------|-------|
| `uid` | string | Owner |
| `mode` | string | `mock`, `practice`, `quick`, `relax` |
| `taskType` | string | `task1` or `task2` |
| `essay` | string | Student's text (at most a few thousand words) |
| `bands` | map | `taskAchievement` / `taskResponse`, `coherence`, `lexical`, `grammar`, `overall` (overall computed in code) |
| `report` | map | Sections: `sentenceAnalysis`, `feedback`, `readability`, `ownVoice`, `sampleResponse`, `vocabulary`, `topicCollocations`, `grammar` |
| `scoreOnly` | boolean | True for the free weekly report |
| `createdAt` | timestamp | New fields (`ownVoice`, `topicCollocations`) appear only on reports after their deploy |
| `wordCount`, `sentenceCount` | number | Used for the Lexical Resource scaling |

Centres do not read this collection. They read scores through `api/center-student.ts` after a check that the student belongs to their centre.

#### `saved_reports/{id}`
Access: **Nobody** (rules deny all; server Admin SDK only). A student's full report, sealed with a server key, so an identical essay returns the same report. Key derived from the essay (hash).

#### `score_locks/{id}`, `score_verifications/{code}`
Access: **Nobody**. Signed records that keep a band stable and back the public score-card check (`/v/:code`, read through `api/verify.ts`).

#### `report_archive/{id}`
Access: **Nobody**. Sealed copies so a student can download the PDF again (`/api/report-pdf`).

#### `used_report_tokens/{tokenId}`
Access: **Nobody**. Tokens already spent (single use).

#### `report_limits/{key}`, `chat_limits/{key}`, `login_limits/{key}`, `user_reports/{key}`
Access: **Nobody**. Counters for refunds, help chat, sign-in attempts and per-user report counts. Refusals happen when a counter cannot be read.

#### `drafts/{uid}`
Access: Browser read and write own. Holds `pages` (map keyed by writing mode: `practice`, `mock`, `quick`, `relax`) and `updatedAt`. Written every few seconds by the writing pages. Max one document per student.

#### `activity/{uid}`
Access: Browser read and write own. `days` map: `{ '2026-09-28': 2 }` (essays finished per local day; at most 4000 days). Feeds the dashboard streak only.

#### `profile_photos/{uid}`
Access: Browser read own. Written by `api/_lib/routes/profilePhoto.ts` after checks on the file.

### 3.3 Human Check

#### `humanReviews/{reviewId}`
Access: Browser get and list by the student who owns it or by the assigned teacher (`teacherId`). Create by the student in the same transaction as the balance decrease. Update by the assigned teacher only, to `checked`.

| Field | Type | Notes |
|-------|------|-------|
| `uid` | string | Student |
| `studentName`, `studentEmail` | string | Shown to the teacher |
| `teacherId`, `teacherName` | string | |
| `mode` | string | Writing mode the essay came from |
| `status` | string | `pending`, then `checked` |
| `priceUZS`, `platformFeeUZS` | number | Must equal the flags at the time |
| `requestedAt`, `checkedAt` | timestamp | |
| `task1`, `task2` | map | Essay, prompt, writing record (characters, pasted characters, writing minutes) |
| `feedbackDocBase64`, `feedbackFileName` | string | Teacher's upload (Word file) |

Teacher's share of the price is the price minus the platform fee.

### 3.4 Notifications and content

#### `notifications/{uid}/items/{itemId}`
Access: Browser read own; update own `read` only. Create by another student for a like (`itemId` = `like_<commentId>_<liker>`), or by the assigned teacher for `human_feedback`.

| Field | Type | Notes |
|-------|------|-------|
| `type` | string | `like`, `human_feedback`, others |
| `fromUserName` | string | ≤ 80 characters |
| `postId`, `postSlug`, `commentId` | string | For like notifications |
| `reviewId` | string | For human feedback |
| `preview` | string | ≤ 100 characters |
| `read` | boolean | Starts false |
| `createdAt` | timestamp | |

#### `announcements/{id}`
Access: Public read. Admin writes. Types drive colour (see DESIGN.md, announcement types).

#### `config/featureFlags`
Access: Browser read when signed in. Admin writes.

| Field | Default in code | Notes |
|-------|-----------------|-------|
| `humanCheckPriceUZS` | 20,000 | Used by the rules when price is not set |
| `humanCheckPlatformFeeUZS` | 5,000 | Must be ≥ 0 |
| Maintenance, prompts and other switches | | Read by `src/hooks/useFeatureFlag.ts` |

#### `blogPosts/{postId}`
Access: Public read when `status == 'published'`. Admin reads drafts through the admin rule. Browser may change `likeCount` only, by ±1, with the matching like document.

| Field | Type | Notes |
|-------|------|-------|
| `title`, `slug`, `body` (HTML, cleaned on show) | string | |
| `status` | string | `draft` or `published` |
| `likeCount` | number | Moves by one with a like |
| `commentCount` | number | Written by the admin panel only |
| `publishedAt`, `updatedAt` | timestamp | |

##### `blogPosts/{postId}/likes/{userId}`
Access: Public read. Create by the owner of the id (post must exist; only `userId` and `createdAt`). Delete by the owner.

##### `blogPosts/{postId}/comments/{commentId}`
Access: Public read. Create by a student (fields `userId`, `displayName` ≤ 60, `photoURL` (Google only), `text` 1 to 2000, `likeCount` 0, `createdAt`). Update: `likeCount` only, ±1 with the like. Delete by author.

##### `blogPosts/{postId}/comments/{commentId}/likes/{userId}`
Access: Public read. Create and delete by owner.

### 3.5 Learning centers

#### `learningCenters/{centerId}`
Access: Browser get for the centre itself. Server writes.

| Field | Type | Notes |
|-------|------|-------|
| `name` | string | Shown on join page and in account |
| `seatPlans` | array | Seat blocks bought: plan, count, price per block; price never below AI cost (`src/lib/centerPricing.ts`) |
| `seatsTotal`, `seatsUsed` | number | Used by the 3-seats-left rule |
| `contractEndsAt` | timestamp | Used by the 30 and 7-day alerts |
| `currentInvite` | string | Token of the live invite link (new) |
| `loginEmail` | string | Centre's sign-in identity; the password is not here |
| `createdAt` | timestamp | |

##### `learningCenters/{centerId}/students/{studentId}`
Access: Browser read for the centre. Written by `api/center-student.ts` only. One document per seat used. Holds the student's uid, name, email, joined time and removal state. The number of documents is the number of seats used.

### 3.6 Centre invite links (new)

#### `centerInvites/{token}`
Access: **Nobody**. Server only.

| Field | Type | Notes |
|-------|------|-------|
| `centerId` | string | |
| `createdAt`, `expiresAt` | timestamp | `expiresAt` = createdAt + 10 minutes |
| `status` | string | `live`, `terminated`, `replaced` |
| `joined` | array | Students who joined through this link: uid, name, email, joinedAt |
| `terminatedAt` | timestamp | |

Joining opens a 15-minute window for the student, carried by an HMAC claim in the browser (`localStorage`), checked on the server.

### 3.7 Telegram (server only)

| Collection | Purpose |
|-----------|---------|
| `bot_users/{telegramId}` | Each student's checks, invites and essay in progress |
| `bot_links/{code}` | Essay behind a "See full feedback" or "Connect my account" link (short-lived) |
| `bot_stats/{day}` | Checks counted per day, shown to the admin with `/admin` |
| `bot_broadcasts/{id}` | Messages the owner sent to all bot students |

All: **Nobody** in the rules; Server only.

### 3.8 Samples (public answers)

Sample answers are stored with a status: `pending`, `approved`, `rejected`. Approved samples appear on `/questions/...` after the next build. To remove one, set `status` to `rejected` in the Firebase console and redeploy.

Collection name and fields: **confirm in `api/_lib/samples/`** before relying on this. It is not named in `firestore.rules`, which means the rules currently give it no client access (it is server-only or admin-only).

## 4. Relationships

```mermaid
erDiagram
  USERS ||--o{ FEEDBACK_REPORTS : "owns (uid)"
  USERS ||--o{ HUMAN_REVIEWS : "requests (uid)"
  USERS ||--o{ NOTIFICATIONS : "receives"
  USERS ||--|| ACTIVITY : "has"
  USERS ||--|| DRAFTS : "has"
  USERS }o--|| LEARNING_CENTERS : "centerId"
  LEARNING_CENTERS ||--o{ CENTER_STUDENTS : "seats used"
  LEARNING_CENTERS ||--o{ CENTER_INVITES : "invite links (server)"
  TEACHERS ||--o{ HUMAN_REVIEWS : "assigned (teacherId)"
  TEACHERS ||--|| TEACHER_AUTH : "login (server)"
  BLOG_POSTS ||--o{ BLOG_LIKES : "likes"
  BLOG_POSTS ||--o{ BLOG_COMMENTS : "comments"
  BLOG_COMMENTS ||--o{ BLOG_COMMENT_LIKES : "likes"
  FEEDBACK_REPORTS ||--o| SAVED_REPORTS : "sealed copy (server)"
  FEEDBACK_REPORTS ||--o| REPORT_ARCHIVE : "PDF copy (server)"
```

## 5. Indexes and queries to watch

Queries the app depends on (confirm the index list in the Firebase console before a release):

| Query | Collection | Fields |
|-------|-----------|--------|
| Student's reports, newest first | `feedback_reports` | `uid` ==, `createdAt` desc |
| Student's reviews | `humanReviews` | `uid` ==, `requestedAt` desc |
| Teacher's reviews | `humanReviews` | `teacherId` ==, `status` ==, `requestedAt` desc |
| Centre's students | `learningCenters/{id}/students` | (no filter) |
| Notifications | `notifications/{uid}/items` | `read` ==, `createdAt` desc |
| Published posts | `blogPosts` | `status` ==, `publishedAt` desc |
| Centre attention list | `feedback_reports` (via `api/center-student.ts`) | server-side `uid` in (centre's students), `createdAt` desc |

## 6. Migrations and cleanup to plan

| Item | Action |
|------|--------|
| Old teacher documents with login fields | Cleaned by the admin Teachers screen and `api/staff-login.ts`; check none remain. |
| Centre students created by hand (no invite link) | Keep; they have confirmed emails. |
| Centres deleted by the admin | Students stay attached (open issue). Plan a cleanup that clears `users.centerId` and marks students removed. |
| Plaintext centre and teacher passwords | Move to hashed storage with a reset flow (open issue). Write a migration that hashes on next sign-in, then removes the old field. |
| Reports without new fields (`ownVoice`, `topicCollocations`) | Not migrated. Shown only on new reports. Tell the owner before backfilling; a backfill costs AI calls. |
| `humanCheck` price flags | Keep the rules' defaults in step with `config/featureFlags`. |

## 7. Rules that the schema must keep

- No client write can change a plan, a balance by more than the price, a report's bands, a centre's seats, or a teacher's login.
- A like counter moves by one and only with the like document.
- A review payment names its review.
- Server-only collections stay without rules; do not add a read rule to them.
- Any new field a browser may write needs a rule with `hasOnly` for its document type.
