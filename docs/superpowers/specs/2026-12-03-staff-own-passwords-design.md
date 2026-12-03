# Teachers and learning centers choose their own password

Date: 2026-12-03 · Status: approved 2026-12-03

## Why

The admin used to type each teacher's and center's password, and the admin panel
could show it again. Partners worry the owner could sign in as them and use their
data. From now on only the partner knows their password: the admin sends a
one-time link, the partner picks the password, and the panel shows the state of
each account and who did what.

## Goals

- The admin never types, sees or receives a teacher's or center's password.
- Passwords are stored only as a one-way hash (scrypt with a random salt). Nobody
  can read one back, including from the Firebase console.
- The admin makes a **setup link** for a teacher or center. It works **once**, for
  **48 hours**. The admin can make a new one at any time (for an expired link, an
  unused one, or a forgotten password); a new link stops the previous one at once.
- The admin panel shows each account's state: *No password yet*, *Link sent, ends
  <time>*, *Link expired*, *Password set on <date>*.
- Every link made and every password set is written to the Activity log, with who
  did it (the admin, or the teacher/center themselves) and when.
- When a password is set, every session already open on that account is signed
  out, so anyone signed in with an older password is thrown out.

## Non-goals

- Center **students** with a login and password (api/center-student.ts). They are
  students of the center, not partners; unchanged.
- The admin's own password (Vercel env + owner session); unchanged.
- Sending the link automatically (Telegram, email). The admin copies it and sends
  it himself. Can be added later.
- "Change my password" inside the portals. A partner who wants a new password
  asks for a new link. (Could be added later with the same server code.)

## Anti-goals

- Any place in the panel or the API where the admin can still read or set a
  partner's password. That would make the promise false.
- A plain password left anywhere in Firestore after the switch.

## Decisions taken with Islom

- Approach 1: our own one-time link (not Firebase's reset email: staff accounts
  have no real email; not the Telegram bot: most partners have not linked it).
- Existing passwords (option B): **they stop working when this ships.** Every
  existing teacher and center needs a new link from the admin before they can
  sign in again.
- The admin can renew an expired or unused link as often as needed.

## How it works

**Storage (server only)**
- `staffAuth/{kind}_{id}` (`kind` is `center` or `teacher`): `{ kind, targetId,
  hash, salt, passwordSetAt, currentLink }`. One record per partner. (Builder's
  call: no login copy here, so a login the admin renames never goes stale.)
- `staffSetupLinks/{sha256(token)}`: `{ kind, targetId, createdAt, expiresAt,
  usedAt, stoppedAt }`. The token itself (32 random bytes, base64url) is only in
  the link; the database keeps its hash, so a leaked database gives no working link.
- firestore.rules: neither collection has a client rule, and the admin catch-all
  rule is changed so it does **not** reach these two collections. Only the server
  (Admin SDK) reads them.
- Logins stay where they are (`learningCenters.login`, `teacherAuth.login`); the
  admin can still change a login. The old plain `password` fields are deleted from `learningCenters` and
  `teacherAuth` by a one-off cleanup when this ships.

**Server: `/api/staff-setup`** (a route in api/combined.ts, because of the
12-function limit; a rewrite in vercel.json)
- `create` (admin only): `{ kind, targetId }` → a new link `https://<site>/setup/<token>`;
  the previous link of that partner is stopped. Logged.
- `status` (admin only): the state of every teacher and center, for the panel.
- `peek` (anyone with the link): whether the link still works, and the name and
  login it is for. Nothing else.
- `set` (anyone with the link): `{ token, password }`. In one transaction: the
  link must be unused, not stopped, not expired; the hash is saved; the link is
  marked used. Then the account's sessions are revoked
  (`auth.revokeRefreshTokens`) and the action is logged.
- Password rule: at least 8 characters.

**Sign-in (api/staff-login.ts)**: centers and teachers are checked against
`staffAuth` (scrypt, constant-time compare). The plain `password` fields are no
longer read. No password set yet → the same "Incorrect login or password" as a
wrong one, so nothing is revealed about the account.

**Setup page `/setup/:token`**: shows "Choose your password for <name>" with the
role and login, a password and a repeat field, and a Save button. States: link
works, link expired, link already used, link stopped (a newer one was made), link
unknown. After saving it sends them to the right portal (`/center-admin` or
`/teacher-portal`) with the login filled in.

**Admin panel**
- Teachers and Centers forms: the password fields are removed. Saving a new
  teacher or center no longer asks for a password.
- Each teacher and center gets an "Access" block: its state (above), a
  "Make setup link" / "Make a new link" button, the link with a Copy button
  (shown right after it is made; afterwards only its end time is shown). The
  account's history is in the Activity log, searchable by name (builder's call).
- The lists show a small state badge, so expired links and "no password yet"
  stand out.
- Activity log: new kinds *Setup link made* (by admin) and *Password set* (actor
  "setup link": the server only knows the link was used, not by whom).
- Portal sign-in screens: a line under the form: "Forgot your password? Ask
  WriteReady for a new setup link."

## Shipping order

1. Deploy the code (Vercel) and the new firestore.rules together (I run
   `firebase deploy --only firestore:rules`, as Islom asked).
2. Run the cleanup that deletes the plain passwords and signs out every
   teacher and center portal session (a session already open keeps working
   for up to an hour, until its current token runs out).
3. Islom makes a link for each teacher and center and sends them. Until then
   they cannot sign in (decision B).

## How it will be checked

- Typecheck (app and api), lint, and the Vercel-style api check
  (see memory: union narrowing on `.ok`).
- A scratchpad script runs the route against a fake Firestore: make link, peek,
  set, reuse (refused), expired (refused), renewed link stops the old one, sign-in
  with the new password works and the old one does not, nothing plain is stored.
- firestore.rules: a scratchpad check that admin, center, teacher and student
  tokens are all refused on `staffAuth` and `staffSetupLinks`, if the rules
  emulator can run here (no Java was found last time; if it still cannot, I say
  so and check the rule text by hand).
- Screens checked in the browser pane with fake data, light and dark; the setup
  page also at phone width. The admin panel is desktop-only.
- Not possible without his sign-in: the real admin panel with live data. No test
  files go into the repo.

## Left to the builder

Exact copy of messages, the look of the Access block within the existing staff
kit, and file names.

## Honest limit

The owner still controls the server and the database, so in theory he could
change the code. What this design guarantees is that nothing in the product lets
anyone read or set a partner's password, and every link is on record.
