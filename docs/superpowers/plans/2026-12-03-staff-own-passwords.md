# Staff Own Passwords Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Teachers and learning centers set their own password through a one-time setup link; the admin can never read or set it, and sees each account's state and history.

**Architecture:** Pure rules (hashing, link state) in `api/_lib/staffSetup.ts`; one new route `staff-setup` in `api/combined.ts`; `api/staff-login.ts` checks the hash in `staffAuth`. A public page `/setup/:token`, an "Access" block in the admin Teachers and Centers sections, new Activity-log kinds, and a firestore.rules change that keeps even the admin out of the two new collections.

**Tech Stack:** Vercel functions (TypeScript, firebase-admin), React 19 + Vite + Tailwind v4, Firestore rules, Node `crypto` (scrypt).

**Spec:** `docs/superpowers/specs/2026-12-03-staff-own-passwords-design.md`

## Global Constraints

- Link: 32 random bytes, base64url; stored only as `sha256(token)` hex; works **once**, for **48 hours**; a new link for the same partner stops the previous one.
- Password: at least **8** characters; stored as scrypt (N=16384, r=8, p=1, keylen 64) with a 16-byte random salt; compared with `timingSafeEqual`.
- Collections: `staffAuth/{kind}_{id}` and `staffSetupLinks/{sha256hex}`; `kind` is `'center' | 'teacher'`. No browser — admin included — may read or write them.
- Logins stay where they are (`learningCenters.login`, `teacherAuth.login`). Changing the spec's "copy login into staffAuth": *builder's call* — staffAuth holds only the hash, so a login the admin renames never goes stale.
- After this ships, plain `password` fields are never read and are deleted by the cleanup script.
- No test files in the repo (Islom's rule): every check script lives in the scratchpad `/private/tmp/claude-501/-Users-islom--claude-spares-spare-2Hhtk1/1aac826a-e93b-4114-837c-0bbfed2dde7a/scratchpad/staff-setup/` (below: `$SP`).
- Never touch live Firestore while testing; never save from the real admin panel.
- api/ must pass the Vercel-style check (union narrowing on `.ok` breaks there — use explicit type guards).
- Copy is plain English, sentence case, no exclamation marks, like the rest of the staff panel.

## Review Focus

1. **Two tabs, one link:** the partner submits the setup form twice (double click, two tabs) → the second is refused as "already used", only one hash is written. Test in Task 2 (`set twice`).
2. **Admin renews while the partner has the old link open:** the old page submits after the new link exists → refused "stopped"; the new link still works. Test in Task 2.
3. **Teacher whose old login is still on the public `teachers` profile (legacy):** staff-login must not fall back to that plain password. Test in Task 3.
4. **Center deleted / teacher deleted after a link was made:** `peek`/`set` answer "unknown link" instead of crashing or creating a stray `staffAuth`. Test in Task 2.
5. **The `/admin` combined form (no `role`) with a center login:** still signs the center in with the new hash. Test in Task 3.

---

### Task 1: Password and link rules

**Files:**
- Create: `api/_lib/staffSetup.ts`
- Check script: `$SP/rules.ts`

**Interfaces:**
- Produces:
  - `type StaffKind = 'center' | 'teacher'`
  - `const SETUP_LINK_MS = 48 * 60 * 60 * 1000`, `const MIN_PASSWORD = 8`
  - `staffAuthId(kind: StaffKind, id: string): string` → `"center_abc"`
  - `makeSetupToken(): { token: string; key: string }` (key = sha256 hex of token)
  - `setupKey(token: string): string` (sha256 hex; `''` for a token that is not 43 base64url chars)
  - `hashPassword(pw: string): Promise<{ hash: string; salt: string }>` (hex)
  - `checkPassword(pw: string, rec: { hash?: unknown; salt?: unknown } | undefined): Promise<boolean>` (false for a missing record, constant-time)
  - `type LinkRecord = { kind: StaffKind; targetId: string; createdAt: number; expiresAt: number; usedAt: number | null; stoppedAt: number | null }`
  - `linkState(rec: LinkRecord | null, currentKey: string | null, key: string, now: number): 'ok' | 'unknown' | 'used' | 'stopped' | 'expired'` — `stopped` also when `currentKey !== key`.
  - `type AccessState = { state: 'none' | 'sent' | 'expired' | 'set'; passwordSetAt: number | null; linkExpiresAt: number | null }`
  - `accessState(auth: { passwordSetAt?: number | null; hash?: unknown } | undefined, link: LinkRecord | null, now: number): AccessState` — a live unused link wins over "set" (a forgotten password being reset shows *sent*).

- [ ] **Step 1: Write `$SP/rules.ts`** with `node:assert` checks:
  - `checkPassword('right-pass1', await hashPassword('right-pass1'))` true; wrong password false; `undefined` record false; two hashes of the same password differ (salt).
  - `setupKey(makeSetupToken().token) === makeSetupToken… key` round trip; `setupKey('short')` is `''`.
  - `linkState`: null → `unknown`; usedAt → `used`; stoppedAt → `stopped`; currentKey other → `stopped`; `now > expiresAt` → `expired`; else `ok`. Order when several apply: unknown, used, stopped, expired.
  - `accessState`: nothing → `none`; live link → `sent` with its end; expired unused link and no hash → `expired`; hash and no live link → `set`.
- [ ] **Step 2: Run** `npx tsx $SP/rules.ts` → fails (module missing).
- [ ] **Step 3: Implement** `api/_lib/staffSetup.ts` with the signatures above (`crypto.scrypt` promisified, `randomBytes`, `createHash`, `timingSafeEqual`). File header comment explains the design in 5–8 lines.
- [ ] **Step 4: Run** `npx tsx $SP/rules.ts` → prints `rules ok`.

### Task 2: The `staff-setup` route

**Files:**
- Create: `api/_lib/routes/staffSetup.ts`
- Modify: `api/combined.ts` (ROUTES: `'staff-setup': () => import('./_lib/routes/staffSetup.js')`), `vercel.json` (rewrite `/api/staff-setup` → `/api/combined?route=staff-setup`, before the catch-all)
- Check script: `$SP/route.ts` with an in-memory Firestore fake `$SP/fakeStore.ts` (collection/doc get/set/update, `where('login','==')`, `runTransaction` that re-reads, `batch`) and a fake `getAuth()` (`revokeRefreshTokens`, `getUserByEmail`).

**Interfaces:**
- Consumes: Task 1; `initFirebase`, `readStaffToken`, `isAdminToken` from `api/_lib/shared.ts`.
- Produces (POST JSON, `default export handler(req, res)`):
  - `{ action: 'create', kind, targetId }` admin → `200 { url, expiresAt }`. 404 when the center/teacher doc does not exist. Writes the link, sets `staffAuth.currentLink = key` (merge), marks the old link `stoppedAt`, adds `admin_log` `{ kind: 'setup_link', summary: 'Setup link made for <name> (<kind>), ends <date>', centerId?/centerName? or teacherId?/teacherName?, actor: 'admin', at }`.
  - `{ action: 'status' }` admin → `200 { centers: Record<id, AccessState>, teachers: Record<id, AccessState> }`.
  - `{ action: 'peek', token }` anyone → `200 { state: LinkState, kind?, name?, login? }` (name/login only when `ok`).
  - `{ action: 'set', token, password }` anyone → `200 { kind, login, portal: '/center-admin' | '/teacher-portal' }`; 400 password too short; 410 `{ state }` when the link is not `ok`. In one transaction: re-check link state, write `staffAuth` `{ kind, targetId, hash, salt, passwordSetAt: now }` (merge, keeps `currentLink`), set link `usedAt`. After commit: `revokeRefreshTokens` for the uid of `<kind>_<id>@writeready.internal` (ignore "user not found"), and `admin_log` `{ kind: 'password_set', summary: '<name> set their password', actor: '<name> (<kind>)', … }`.
  - 401 for create/status without an admin token; 405 for non-POST; site URL from `process.env.SITE_URL ?? 'https://writeready.uz'` — *builder checks the real origin used elsewhere in api/ and reuses it.*

- [ ] **Step 1: Write `$SP/route.ts`** cases (each asserts status and stored docs):
  - create → url ends with a 43-char token; `staffSetupLinks` has the sha256 key, not the token; `admin_log` has `setup_link`.
  - peek ok shows name and login; set with 7 chars → 400; set with 8 → 200 and `staffAuth` has hash+salt and **no field equals the password**; revoke called.
  - set twice (same token) → second 410 `used` (Review Focus 1).
  - create again after a first link → old link peek `stopped`, set with old token 410 `stopped`, new token works (Review Focus 2).
  - expired link (clock +48h+1s) → 410 `expired`; admin can create a new link and it works.
  - link for a deleted center → peek `unknown`, set 410 and no `staffAuth` written (Review Focus 4).
  - create/status without admin token → 401. status returns `set` / `sent` / `expired` / `none` correctly.
- [ ] **Step 2: Run** `npx tsx $SP/route.ts` → fails.
- [ ] **Step 3: Implement** the route and wiring. Error shape `{ error, code }` like `centerInvite.ts`.
- [ ] **Step 4: Run** `npx tsx $SP/route.ts` → `route ok`; `npx tsc -p tsconfig.api.json --noEmit` clean.

### Task 3: Sign-in uses the hash

**Files:**
- Modify: `api/staff-login.ts` (center branch ~l.166, teacher branch ~l.182, `findTeacherLogin`)
- Check script: `$SP/login.ts` (same fakes)

**Interfaces:**
- Consumes: `checkPassword`, `staffAuthId` (Task 1).
- Produces: unchanged response shapes.

- [ ] **Step 1: Write `$SP/login.ts`:** center with `staffAuth` hash signs in with role `center` and with no role (Review Focus 5); the old plain `learningCenters.password` alone is refused; teacher with hash signs in; teacher with only a legacy public-profile password is refused and the legacy move no longer copies a password (Review Focus 3); inactive teacher still 403; no `staffAuth` → 401 with the same message as a wrong password.
- [ ] **Step 2: Run** → fails.
- [ ] **Step 3: Implement.** `findTeacherLogin` returns `{ teacherId, legacy }` only; the legacy move copies the login and deletes both public fields without writing a password. Both branches load `staffAuth/<kind>_<id>` and call `checkPassword`.
- [ ] **Step 4: Run** `npx tsx $SP/login.ts` → `login ok`; api typecheck clean.

### Task 4: firestore.rules and the cleanup script

**Files:**
- Modify: `firestore.rules` (admin catch-all l.115: `match /{collection}/{document=**} { allow read, write: if isAdmin() && !(collection in ['staffAuth', 'staffSetupLinks']); }`; add explicit `match /staffAuth/{id} { allow read, write: if false; }` and the same for `staffSetupLinks`, with a comment)
- Create: `scripts/clean-staff-passwords.ts` (one-off, kept in repo like other scripts; run with the service account env the other scripts use — *builder copies their init*). Deletes `password` from every `learningCenters` doc and every `teacherAuth` doc, prints counts. `--dry-run` prints only.
- Check script: `$SP/rules.test.ts` with `@firebase/rules-unit-testing` installed in `$SP` (not the repo), run via `npx firebase emulators:exec --only firestore --project demo-staff "npx tsx $SP/rules.test.ts"` from the repo root.

- [ ] **Step 1: Write `$SP/rules.test.ts`:** admin token (`staff: 'admin'`, provider custom) is denied get/set on `staffAuth/center_x` and `staffSetupLinks/k`; center, teacher and student are denied; admin is still allowed on `learningCenters/x`, `teacherAuth/x`, `admin_log/y` and `users/u`.
- [ ] **Step 2: Run** → staffAuth admin read is allowed (fails).
- [ ] **Step 3: Change the rules.**
- [ ] **Step 4: Run** → all pass. Also `npx tsx scripts/clean-staff-passwords.ts --dry-run` must refuse to run without credentials rather than crash (live run is in Task 8).

### Task 5: Setup page `/setup/:token`

**Files:**
- Create: `src/pages/StaffSetupPage.tsx`, `src/lib/staffSetup.ts` (client calls `peekSetupLink(token)`, `setStaffPassword(token, password)`, `makeSetupLink(kind, targetId)`, `getAccessStates()` — the last two send the admin ID token from `adminAuth`)
- Modify: `src/App.tsx` (lazy route `/setup/:token`), `src/pages/CenterAdminPage.tsx` and `src/pages/TeacherPortalPage.tsx` (read `?login=` into the sign-in form; a line under the form: "Forgot your password? Ask WriteReady for a new setup link.")
- Modify: `src/components/staff/StaffLogin.tsx` (optional `initialLogin` prop, optional `footnote` prop)

**Interfaces:**
- Consumes: Task 2 responses.
- Produces: `src/lib/staffSetup.ts` exports above, typed with `AccessState` mirrored as a client type.

- [ ] **Step 1:** Build the page in the staff look (StaffLogin's card): title "Choose your password", line "For <name> · <Teacher|Learning center> · login <mono login>", `PasswordInput` "New password" (hint "At least 8 characters.") and "Repeat it", Save. States: loading; ok form; `expired` "This link has ended. Ask WriteReady for a new one."; `used` "This link was already used. If you forgot your password, ask WriteReady for a new link."; `stopped` "A newer link was made, so this one no longer works. Use the latest link you got."; `unknown` "This link does not work. Check that you copied all of it."; network error with Retry. Mismatch and too-short errors inline; the button is busy while saving; success navigates to `portal?login=<login>`. `noindex` meta like other private pages.
- [ ] **Step 2: Check in the browser pane** with `writeready-dev` and a temporary `window.fetch` patch for `/api/staff-setup` (scratchpad snippet, removed after): every state, light and dark, 390px width; Tab order; Enter submits.

### Task 6: Admin panel — Access block, no password fields

**Files:**
- Create: `src/components/staff/AccessPanel.tsx` (`AccessPanel({ kind, targetId, name, access, onChanged })`)
- Modify: `src/pages/writing/admin/TeachersSection.tsx`, `src/pages/writing/admin/CentersSection.tsx`, `src/firebase/teachers.ts` (drop `password` from `Teacher`, `CreateTeacherInput`, `getTeachers` merge, `createTeacher`, `secureLegacyTeacherLogins` copies login only), `src/pages/writing/admin/adminLog.ts` (kinds `setup_link` "Setup link made", `password_set` "Password set"; add `teacherId?`, `teacherName?` to the entry), `src/pages/writing/admin/ActivityLogSection.tsx` (a new filter group "Access" with both kinds; show teacherName like centerName).

- [ ] **Step 1:** Remove every password field, state and validation from both sections ("Fill in the name and login." / "…login and contract end date."); the success notice after adding says "Teacher added. Make a setup link so they can choose their password." (same idea for centers).
- [ ] **Step 2:** `AccessPanel`: state line (*No password yet* / *Link sent · ends <date time>* / *Link expired <date>* / *Password set <date>*), primary button "Make setup link" (or "Make a new link" when one exists, with a one-line confirm "The current link stops working." only when a live link exists), after creating: the URL in a mono read-only field with Copy and "Send it to them yourself, e.g. on Telegram. It works once, for 48 hours." The URL is only kept in component state.
- [ ] **Step 3:** Both sections load `getAccessStates()` once with their list and refresh it after a link is made; list rows show a small badge for `none` / `expired` (warn tone) and `sent`; detail view shows `AccessPanel` right under the header. If `status` fails, the rows show no badge and the panel says "Could not load access state" with Retry.
- [ ] **Step 4: Check** `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, and in the browser pane via a temporary preview route with fake data (as in memory "checking-signed-in-screens"): both sections, light and dark, desktop width only. Remove the route.

### Task 7: Whole check

- [ ] Run, all clean: `npx tsc -p tsconfig.app.json --noEmit`, `npx tsc -p tsconfig.api.json --noEmit`, the Vercel-style api check, `npm run lint`, `npm run build`, `npx knip` (no new unused exports), and all four `$SP` scripts again.
- [ ] `grep -rn "password" src/pages/writing/admin/TeachersSection.tsx src/pages/writing/admin/CentersSection.tsx src/firebase/teachers.ts` shows only center-*student* password code.
- [ ] `git status` shows no preview routes or scratch files.

### Task 8: Ship (only after Islom says go — it locks every partner out until they get a link)

- [ ] Ask Islom to confirm the time. Then commit, push (Vercel deploys), `firebase deploy --only firestore:rules`, and run `npx tsx scripts/clean-staff-passwords.ts` (dry run first, show counts).
- [ ] After deploy: `curl -X POST https://<site>/api/staff-setup -d '{"action":"peek","token":"x"}'` answers `unknown`, not 404.
- [ ] Tell Islom what was and was not checked live, and that each teacher and center now needs a link.
