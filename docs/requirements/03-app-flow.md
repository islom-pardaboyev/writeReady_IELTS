# WriteReady IELTS: App Flow

Status: 2026-10-25. Describes the live flows, including the center invite flow (committed and in the latest production deploy, commit 94f0ee5). Routes are from `README.md`.

Companion documents: [PRD](01-product-requirements.md), [TRD](02-technical-requirements.md), [Design brief](04-design-brief.md).

---

## 1. Site map

```mermaid
flowchart TD
  Landing["/ Landing"] --> Pricing["/pricing"]
  Landing --> FAQ["/faq"]
  Landing --> Blog["/blog"]
  Landing --> Questions["/questions"]
  Landing --> Auth["/auth Sign in / up"]
  Questions --> QuestionPage["/questions/:task/:slug Sample answer"]
  Auth --> Dashboard["/dashboard"]
  Auth --> JoinLink["/join/:token Center link"]
  Dashboard --> Modes["/writing/mock | practice | quick | relax"]
  Dashboard --> LevelTest["/level-test"]
  Modes --> Feedback["/feedback/:id Report"]
  Dashboard --> Feedback
  Feedback --> HumanReview["/human-review/:id"]
  Dashboard --> Account["/account"]
  Auth -.staff login.-> CenterPortal["/center-admin"]
  Auth -.staff login.-> TeacherPortal["/teacher-portal"]
  Auth -.staff login.-> Admin["/admin"]
  Landing --> Verify["/v/:code Score-card check"]
```

Public pages (no sign-in): `/`, `/pricing`, `/faq`, `/blog`, `/privacy`, `/terms`, `/questions`, `/v/:code`.

## 2. Sign-in and sign-up

```mermaid
flowchart TD
  Start[Visitor opens /auth] --> Choice{How to sign in}
  Choice -->|Password| PW[Enter email and password]
  Choice -->|Google| GG[Google sign-in]
  Choice -->|Email code| EC[Enter email]
  PW --> Verified{Email confirmed?}
  Verified -->|No| Confirm[Emailed confirmation step]
  Verified -->|Yes| Home[Dashboard]
  Confirm --> Home
  EC --> Code[Enter 6-digit code from email]
  Code --> Home
  GG --> Home
  Choice -->|Staff| Staff[Staff login: admin, center or teacher]
  Staff --> StaffHome[Staff portal]
```

Rules that shape this flow:

- A new account always starts on the **Free** plan with no expiry.
- A password account can use the site only after its email is confirmed.
- Staff sign-in gives a role claim; the browser never chooses the role.
- Wrong codes: 20 per address per day. Repeated wrong passwords slow down.

## 3. Writing and receiving a report

This is the core flow.

```mermaid
flowchart TD
  Write["Student writes in a mode<br/>Mock, Practice, Quick, Relax"] --> Draft["Draft saved every few seconds"]
  Write --> Submit["Press Get feedback"]
  Submit --> Pre["Pre-check: plan and allowance"]
  Pre -->|No allowance| Pay["Show plans and balance"]
  Pre -->|Allowed| Token["Signed token, 3 minutes, one use"]
  Token --> Guard{"Essay guard<br/>100 sentences max"}
  Guard -->|Too long| Refuse["Refused before charge"]
  Guard -->|OK| Mark["Server spends the token, calls the model"]
  Mark --> Stream["Report streams in; loader shows real progress"]
  Stream --> Check{"Report valid with real bands?"}
  Check -->|No| Refund["Refund; nothing saved"]
  Check -->|Yes| Save["Saved, bands rounded in code"]
  Save --> Report["/feedback/:id opens"]
  Refund --> Retry["Message: try again; allowance back"]
```

Notes:

- The loader does not say "you can leave this page". Leaving mid-run is not shown to be safe, because the server saves the report in the same request that streams it.
- The free weekly report follows the same path but shows only the scores (score-only).
- Re-sending an identical essay returns the saved report without a new AI call.

### The feedback report

Tabs in order: **Your essay**, **By criterion**, **Readability** (with "Make it sound like you"), **Sample answer**, **Vocabulary** (with topic collocations), **Grammar**, **Spelling**, **Practice**.

```mermaid
flowchart LR
  Report[Report /feedback/:id] --> Tabs{Tab}
  Tabs --> Essay[Your essay: sentences marked by type]
  Tabs --> Crit[By criterion: four criteria with bands]
  Tabs --> Read[Readability and own voice]
  Tabs --> Sample[Sample answer]
  Tabs --> Vocab[Vocabulary and collocations]
  Tabs --> Gram[Grammar]
  Tabs --> Spell[Spelling]
  Tabs --> Prac[Practice]
  Prac --> Write2[Write a sentence with the word]
  Write2 --> Check[Check with AI: one paid call]
```

Each tab is optional: a section that does not apply (for example "Make it sound like you" when the essay is already personal) is hidden.

Practice and Spelling checks call the API. Do not press them in tests.

## 4. Human Check

```mermaid
flowchart TD
  Rep[Student on a report] --> Ask[Ask a teacher]
  Ask --> Pick[Pick an active teacher]
  Pick --> Bal{Balance covers price?}
  Bal -->|No| TopUp[Show balance and how to top up]
  Bal -->|Yes| Send[Send essay plus writing record]
  Send --> Tx[One transaction: take price from balance, create review]
  Tx --> Pending[Review: pending]
  Pending --> Teacher[Teacher portal: essay, writing record]
  Teacher --> Upload[Upload feedback document]
  Upload --> Checked[Review: checked]
  Checked --> Notify[Student notified in Telegram and in app]
  Notify --> Open["/human-review/:id"]
```

The writing record (time spent, characters pasted in) is a hint for the teacher. It is shown as "34 min of writing, 2% pasted in". Large pasted shares are shown in amber, not as proof.

## 5. Plans and payment

```mermaid
flowchart TD
  Pricing["/pricing"] --> Choose[Choose Basic, Standard, Premium or Lifetime]
  Choose --> Transfer["Pay by card transfer for one month"]
  Transfer --> Admin[Owner confirms payment and sets the plan in admin]
  Admin --> Active[Plan active with expiry date]
  Active --> Expiry{Expired?}
  Expiry -->|Yes| Free[Back to Free, no automatic renewal]
  Expiry -->|No| Use[Monthly allowance used for reports]
```

Students can also top up a UZS balance for Human Check (owner-confirmed, same as a plan). Nothing renews automatically.

## 6. Learning-center flows

### 6.1 Center signs in and manages students

```mermaid
flowchart TD
  CLogin[Center signs in at /auth or staff login] --> Portal["/center-admin"]
  Portal --> Overview[Overview: needs attention, trends, seats, contract alerts]
  Portal --> Students[Students list]
  Portal --> Invite[Invite link panel]
  Students --> Detail[Student detail: scores, trend, last activity]
  Students --> Remove[Remove student]
```

### 6.2 Invite link (new, live in production)

```mermaid
sequenceDiagram
  participant C as Center portal
  participant S as Server
  participant St as Student browser
  participant DB as Firestore
  C->>S: Create invite (center token)
  S->>DB: Write centerInvites/token (10 min life), set center.currentInvite
  S-->>C: Link, QR code, countdown
  St->>S: Open /join/:token (peek, public)
  S-->>St: Center name, seats left, time left
  St->>St: Sign in or sign up
  St->>S: Join (student token)
  S->>DB: Check seats and window; keep plan unless paid plan is confirmed
  S->>DB: Create student record; mark email confirmed for it
  S-->>St: Joined; shows plan and center
  Note over St,S: Student has 15 min to finish joining after opening
  C->>S: Terminate link (confirm)
  S->>DB: Mark invite terminated
```

Decisions in this flow:

- One class link can be used by many students until time or seats run out.
- A paid personal plan is confirmed before it is replaced; a lifetime plan is kept.
- A student can leave the center from **My account** ("Leave <center>").
- The join page tells the student that the center sees their name, email and scores.

### 6.3 Attention list

The overview lists students who need attention. Thresholds (in `src/lib/centerInsights.ts`; defaults chosen by the developer, not yet tested with real centres):

| Signal | Rule |
|--------|------|
| Inactive | No essay for 7 days, after a 3-day grace period |
| Band drop | Average falls by 0.5 band or more |
| Contract | Ends in 30 or 7 days |
| Seats | 3 or fewer places left |

## 7. Teacher portal

1. Teacher signs in with a password held on the server (`teacherAuth`).
2. Sees pending Human Check reviews assigned to them (only their own; rules enforce it).
3. Opens an essay, reads the sentence-level text and the writing record.
4. Uploads a feedback document; the review becomes checked; the student is notified.

## 8. Admin panel

Sections: Overview, Prompts, Plans and balances, Announcements, Centers, Teachers, Blog, Samples (approval queue), Settings (feature flags, Human Check price and fee, maintenance mode, score test), Users, Telegram bot statistics.

Admin actions that matter:

- **Maintenance mode**: blocks writing for students while on.
- **Score test**: pick one account, mark an essay, see bands only. Spends no allowance; each run is still one AI call.
- **Samples**: approve or reject. Approval calls the deploy hook so the public page is rebuilt.

## 9. Sample answers (public and approval)

```mermaid
flowchart TD
  Essay[Student's essay marked Band 7 or higher] --> Offer[Feedback page offers to share anonymously]
  Offer --> Yes{Student agrees?}
  Yes -->|No| End1[Nothing shared]
  Yes -->|Yes| Limit{Under 3 shares today?}
  Limit -->|No| End2[Asked to try tomorrow]
  Limit -->|Yes| Clean[Server checks band, removes personal details]
  Clean --> Tg[Sent to owner in Telegram]
  Tg --> Decide{Owner presses}
  Decide -->|Reject| End3[Status rejected]
  Decide -->|Approve| Hook[Deploy hook; rebuild]
  Hook --> Live[Public page /questions/... live]
```

## 10. Telegram

- **Teacher and admin bot:** bug reports, teacher notifications, sample approval. Only presses from the admin chat count.
- **Student bot:** runs a short check (a quick essay check) and sends a "See full feedback" link. The link opens `/bot-link`, which asks the student to sign in, then shows the report. Students can also connect their account.
- **Owner broadcasts** go to all bot students through `bot_broadcasts`.

## 11. Error and recovery paths

| Situation | What the user sees | What the system does |
|-----------|--------------------|----------------------|
| No allowance left | Plans and balance | Nothing charged |
| Server cannot mark the essay | "Try again"; allowance back | Refund; nothing saved |
| Essay over 100 sentences | Message to shorten it | Refused before charge |
| Token expired (more than 3 minutes) | Ask to submit again | Token rejected |
| Email code wrong | Try again | Counted toward the daily limit |
| Maintenance on | Notice with the time | Writing blocked; admin can still reach the panel |
| Rules not published yet (after a deploy) | Staff see "sign in again" | Sign in again after the rules are published |
| Centre invite expired | "This link has ended; ask your center for a new one" | Link not usable |

## 12. Screens that must not change style

Mock exam, Practice, Quick write and Relax keep their own look (blue and violet, Inter, no display face). Changes to those four are out of scope; see the [design brief](04-design-brief.md).
