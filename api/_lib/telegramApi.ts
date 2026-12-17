import { createHash } from 'crypto';

/**
 * Calls to the Telegram Bot API for the student bot (with its own token,
 * TELEGRAM_STUDENT_BOT_TOKEN). The admin bot in api/report.ts is separate.
 */

export class TelegramError extends Error {
  constructor(
    public method: string,
    public code: number,
    description: string,
    /** Seconds Telegram asks to wait, when it says too many messages were sent (429). */
    public retryAfter?: number,
  ) {
    super(`${method}: ${code} ${description}`);
  }
  /** The student blocked the bot or deleted their account: stop writing to them. */
  get unreachable(): boolean {
    return this.code === 403;
  }
}

/**
 * Errors from before the request left this server (the connection to Telegram
 * could not be made). Nothing reached Telegram, so trying again is always safe,
 * even for sendMessage.
 */
const CONNECT_FAILURES = new Set(['UND_ERR_CONNECT_TIMEOUT', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN']);

/** True for a failure to reach Telegram at all (as opposed to Telegram answering with an error). */
export function isNetworkError(e: unknown): boolean {
  const code = (e as { cause?: { code?: string } } | null)?.cause?.code;
  return e instanceof TypeError && typeof code === 'string' && (CONNECT_FAILURES.has(code) || code.startsWith('UND_ERR') || code === 'ECONNRESET');
}

/** fetch that tries once more when the connection to Telegram times out, which happens now and then from Vercel. */
async function fetchTelegram(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (e) {
    const code = (e as { cause?: { code?: string } } | null)?.cause?.code;
    if (!code || !CONNECT_FAILURES.has(code)) throw e;
    await new Promise((r) => setTimeout(r, 500));
    return fetch(url, init);
  }
}

export async function tg<T = unknown>(method: string, body: Record<string, unknown>): Promise<T> {
  return studentBot.tg<T>(method, body);
}

export interface Upload {
  /** The form field Telegram expects the file in, e.g. 'photo'. */
  field: string;
  name: string;
  type: string;
  data: Buffer;
}

/**
 * The same, sending a file from this server (a picture the admin chose).
 * Telegram answers with the file's id, which later messages reuse instead of
 * uploading it again.
 */
export async function tgUpload<T = unknown>(method: string, fields: Record<string, unknown>, file: Upload): Promise<T> {
  return studentBot.tgUpload<T>(method, fields, file);
}

interface BotApi {
  tg<T = unknown>(method: string, body: Record<string, unknown>): Promise<T>;
  tgUpload<T = unknown>(method: string, fields: Record<string, unknown>, file: Upload): Promise<T>;
  /** Downloads a file a user sent the bot (getFile, then the file address). */
  download(fileId: string): Promise<Buffer>;
}

/**
 * Calls for one bot, by the name of the variable holding its token. The
 * student bot (TELEGRAM_STUDENT_BOT_TOKEN) and @writeready_bot
 * (TELEGRAM_TOKEN, which also sends the crash reports from api/report.ts and
 * runs the question inbox, api/_lib/questionInbox) each have their own.
 */
export function botApi(tokenVar: string): BotApi {
  const token = () => {
    const t = process.env[tokenVar];
    if (!t) throw new Error(`${tokenVar} is not set`);
    return t;
  };
  const call = async <T>(method: string, init: { headers?: Record<string, string>; body: string | FormData }): Promise<T> => {
    const res = await fetchTelegram(`https://api.telegram.org/bot${token()}/${method}`, { method: 'POST', ...init });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean; result?: T; error_code?: number; description?: string; parameters?: { retry_after?: number };
    } | null;
    if (!res.ok || !data?.ok) {
      throw new TelegramError(method, data?.error_code ?? res.status, data?.description ?? 'request failed', data?.parameters?.retry_after);
    }
    return data.result as T;
  };
  return {
    tg: <T>(method: string, body: Record<string, unknown>) => call<T>(method, {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    tgUpload: <T>(method: string, fields: Record<string, unknown>, file: Upload) => {
      const form = new FormData();
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined) form.append(key, typeof value === 'string' ? value : JSON.stringify(value));
      }
      form.append(file.field, new Blob([new Uint8Array(file.data)], { type: file.type }), file.name);
      return call<T>(method, { body: form });
    },
    async download(fileId: string) {
      const file = await call<{ file_path?: string }>('getFile', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file_id: fileId }) });
      if (!file.file_path) throw new Error('Telegram gave no file path');
      const res = await fetchTelegram(`https://api.telegram.org/file/bot${token()}/${file.file_path}`);
      if (!res.ok) throw new Error(`file download failed: ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    },
  };
}

const studentBot = botApi('TELEGRAM_STUDENT_BOT_TOKEN');

/**
 * The secret Telegram sends with every update (X-Telegram-Bot-Api-Secret-Token),
 * derived from the bot token so there is no second secret to keep. Only
 * Telegram, which was given it when the webhook was set, can send it.
 */
export function webhookSecret(token: string): string {
  return createHash('sha256').update(`writeready-student-bot:${token}`).digest('hex').slice(0, 48);
}

let username: string | null = null;

/** The bot's @username, for invite links. Asked once per server start. */
export async function botUsername(): Promise<string> {
  if (!username) username = (await tg<{ username: string }>('getMe', {})).username;
  return username;
}

/** Telegram HTML mode only needs these three escaped. */
export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
