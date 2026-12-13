import type { VercelRequest, VercelResponse } from '@vercel/node';
import { initFirebase } from '../shared.js';
import { db } from '../db.js';
import { botApi } from '../telegramApi.js';
import { cronAllowed } from '../cronAuth.js';

/**
 * POST /api/bot-update-notice?sha=<commit>: after a production deploy, each
 * bot whose code changed tells the admins (TELEGRAM_ADMIN_IDS) that it is
 * updated, with the commits that went live. Students hear nothing.
 *
 * Called by .github/workflows/bot-update-notice.yml once Vercel reports the
 * production deployment succeeded, with `Authorization: Bearer <CRON_SECRET>`
 * (the same secret as the other internal jobs; the repository needs a
 * CRON_SECRET Actions secret). Without it the call is refused before anything
 * is read or sent. It only ever speaks about the commit this deployment is
 * running (VERCEL_GIT_COMMIT_SHA), and once per commit (bot_deploys/last, in
 * a transaction), so calling it again sends nothing.
 *
 * What changed comes from GitHub's compare API (the repository is public),
 * from the commit the last notice was about to this one. A private repository
 * needs GITHUB_TOKEN in Vercel (see github() below).
 */

const REPO = 'islom-pardaboyev/writeReady_IELTS';
const LAST = 'bot_deploys/last';

interface Bot {
  name: string;
  tokenVar: string;
  /** A changed file belongs to this bot when its path starts with one of these. */
  paths: string[];
}

/** Files both bots use. */
const SHARED = ['api/_lib/telegramApi.ts', 'api/_lib/telegramText.ts', 'api/combined.ts'];

const BOTS: Bot[] = [
  {
    name: '@writeready_student_bot',
    tokenVar: 'TELEGRAM_STUDENT_BOT_TOKEN',
    paths: [
      ...SHARED,
      'api/_lib/studentBot.ts', 'api/_lib/routes/telegram.ts', 'api/_lib/routes/botDaily.ts', 'api/_lib/routes/botLink.ts',
      'api/_lib/routes/botBroadcast.ts', 'api/_lib/routes/tgApp.ts', 'api/_lib/dailyPractice.ts', 'api/_lib/dailyWords.ts',
      'api/_lib/practice/', 'api/_lib/channelGate.ts', 'api/_lib/broadcast.ts', 'api/_lib/botSave.ts', 'api/_lib/writingTips.ts',
      'api/_lib/telegramAuth.ts', 'api/_lib/vocab/',
      // The Mini App opens from this bot.
      'src/pages/TelegramAppPage.tsx', 'src/components/miniapp/', 'src/lib/telegramWebApp.ts',
    ],
  },
  {
    name: '@writeready_bot',
    tokenVar: 'TELEGRAM_TOKEN',
    paths: [...SHARED, 'api/_lib/routes/questionBot.ts', 'api/_lib/questionInbox/', 'api/_lib/vocabBot/'],
  },
];

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

interface Compare {
  commits?: { sha: string; commit: { message: string } }[];
  files?: { filename: string; previous_filename?: string }[];
}

async function github<T>(path: string): Promise<T> {
  // GITHUB_TOKEN (a fine-grained token with read access to Contents on this one
  // repository) lets this work once the repository is private. Without it, only
  // a public repository can be read.
  const token = process.env.GITHUB_TOKEN;
  const res = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'writeready-deploy-notice',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub ${path}: ${res.status}`);
  return (await res.json()) as T;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!cronAllowed(req)) return res.status(401).json({ error: 'Unauthorized' });

  const live = process.env.VERCEL_GIT_COMMIT_SHA ?? '';
  const asked = typeof req.query.sha === 'string' ? req.query.sha : '';
  if (process.env.VERCEL_ENV !== 'production' || !live) return res.status(200).json({ skipped: 'not production' });
  // The workflow may arrive before the domain points at the new deployment; it asks again.
  if (asked && asked !== live) return res.status(409).json({ error: 'This deployment is not that commit yet.' });

  initFirebase();
  const fs = db();
  const ref = fs.doc(LAST);
  const prev = await fs.runTransaction(async (t) => {
    const snap = await t.get(ref);
    const sha = snap.exists ? String(snap.data()?.sha ?? '') : '';
    if (sha === live) return null;
    t.set(ref, { sha: live, at: new Date() });
    return sha;
  });
  if (prev === null) return res.status(200).json({ skipped: 'already sent for this commit' });

  try {
    // The first time there is no last notice: compare with the commit before.
    const base = prev || (await github<{ parents: { sha: string }[] }>(`commits/${live}`)).parents[0]?.sha;
    if (!base) return res.status(200).json({ skipped: 'no earlier commit' });
    const diff = await github<Compare>(`compare/${base}...${live}`);
    const files = (diff.files ?? []).flatMap((f) => [f.filename, f.previous_filename ?? '']).filter(Boolean);
    const commits = (diff.commits ?? []).map((c) => ({ sha: c.sha.slice(0, 7), title: c.commit.message.split('\n')[0] }));

    const admins = (process.env.TELEGRAM_ADMIN_IDS ?? '').split(',').map((id) => id.trim()).filter((id) => /^\d{1,20}$/.test(id));
    const sent: Record<string, string> = {};
    for (const bot of BOTS) {
      const changed = files.filter((f) => bot.paths.some((p) => f === p || (p.endsWith('/') && f.startsWith(p))));
      if (changed.length === 0) continue;
      const text = [
        `✅ <b>${bot.name} is updated</b>`,
        'The new version is live.',
        '',
        ...commits.slice(-8).map((c) => `• ${escapeHtml(c.title)} <code>${c.sha}</code>`),
        commits.length > 8 ? `…and ${commits.length - 8} more` : '',
        '',
        `<a href="https://github.com/${REPO}/compare/${base.slice(0, 7)}...${live.slice(0, 7)}">${changed.length} bot file(s) changed</a>`,
      ].filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n');
      const api = botApi(bot.tokenVar);
      const results = await Promise.allSettled(admins.map((chat_id) =>
        api.tg('sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true })));
      sent[bot.name] = `${results.filter((r) => r.status === 'fulfilled').length}/${admins.length} admins`;
      for (const r of results) if (r.status === 'rejected') console.error(`bot-update-notice: ${bot.name}:`, r.reason);
    }
    return res.status(200).json({ commit: live.slice(0, 7), sent });
  } catch (e) {
    console.error('bot-update-notice: failed:', e);
    // Let the next call try again for this commit.
    await ref.set({ sha: prev, at: new Date() }).catch(() => {});
    return res.status(500).json({ error: 'Could not send the notice.' });
  }
}
