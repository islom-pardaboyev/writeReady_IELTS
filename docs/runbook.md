# Runbook: website, Telegram bot, Mini App

## Is it up?

`https://www.writeready.uz/api/health` answers `{"ok":true}`. With `Authorization: Bearer <CRON_SECRET>` it also says which commit is live: `{"ok":true,"commit":"abc1234"}`.
`503` means the database does not answer. Point a free uptime monitor at it, so
you hear when the whole site is down (the error alerts cannot say that).

## Alerts

They arrive from @writeready_bot in the `CHAT_ID` chat.

| Alert | What to do |
|---|---|
| 🔥 SERVER ERROR | `vercel logs https://www.writeready.uz`; the full record is in Firestore `error_events`. If it started with a deploy, roll back |
| 🌐 WEBSITE / 📱 MINI APP ERROR | Open the page named. Anyone can send these, so read them as hints |
| 💸 AI SPEND | Admin → AI usage. Budget: `AI_DAILY_BUDGET_USD` in Vercel (default 5). It only warns; also set a monthly limit in the Anthropic console |

## Rollback

**Site, API and bot** (one deployment):

```bash
vercel rollback
```

On the Hobby plan this goes back one production deployment only. For anything
older, revert the commit and push:

```bash
git revert <commit>
```

After a rollback check `/api/health`. Vercel then stops moving the domain to new
pushes until you promote a deployment (`vercel promote <url>`).

**Database rules** are not part of the Vercel deployment:

```bash
git show <good-commit>:firestore.rules > firestore.rules
```

```bash
firebase deploy --only firestore:rules
```

## Changing the live database

- Try it locally first. Needs Java and the Firebase CLI:

```bash
npm run emulators
```

```bash
VITE_USE_EMULATORS=1 npm run dev
```

  For the API or a script against the test database, set
  `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080` and
  `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`.
- Data scripts in `scripts/` only read unless given their write flag. Run them
  without it first.
- Order for a change of shape: add the new field and read both, deploy; move the
  data; remove the old field in a later deploy. A rollback then still works.

## Indexes

`firestore.indexes.json` lists the composite indexes the code's queries need.
Only two queries combine a filter with a sort on another field; everything
else uses a single field (built in) or equality filters only (Firestore
merges those without a composite index):

| Index | Used by |
|---|---|
| `feedback_reports`: `uid` ↑, `createdAt` ↓ | the dashboard progress chart and the error-pattern history (`src/firebase/firestore.ts`) |
| `blogPosts`: `status` ↑, `publishedAt` ↓ | the blog list on the home page, the blog and the related posts (`src/firebase/blog.ts`) |

A new query that filters on one field and sorts on another needs its entry
here. The emulator does not check indexes, so a missing one only shows up on
the live database as a "requires an index" error with a link.

Before the first deploy of this file, compare it with what the project
already has, because the same two queries run today with indexes someone
made in the console:

```bash
firebase firestore:indexes --project writing-database-d0b7c
```

Add anything listed there that is missing from the file (and its
`fieldOverrides`), then deploy. Answer **no** if the CLI offers to delete
indexes that are not in the file; `--force` would delete them without asking.

```bash
firebase deploy --only firestore:indexes
```

## Backups

Set up once (the last two need the Blaze plan):

```bash
firebase firestore:databases:update "(default)" --delete-protection ENABLED
```

```bash
firebase firestore:databases:update "(default)" --point-in-time-recovery ENABLED
```

```bash
firebase firestore:backups:schedules:create --database "(default)" --recurrence DAILY --retention 14d
```

Check:

```bash
firebase firestore:backups:list
```

**Restore** goes into a new database, never over the live one:

```bash
firebase firestore:databases:restore --backup <backup name> --database restored
```

Copy back what was lost from `restored`. Try a restore once before you need it.
A backup you have never restored is a guess. Sign-in accounts are not in these
backups; export them with `firebase auth:export users.json` and keep the file
private.

## Optional clean-up

Firestore TTL policies on `expireAt` keep `error_events`, `ai_calls` and the
used report tokens from growing for ever.
