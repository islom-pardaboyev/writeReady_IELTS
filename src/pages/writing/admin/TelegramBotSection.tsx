import phoneArt from "@/assets/people/phone.svg";
import { PageHeading } from "@/components/staff/parts";
import { Reveal, Figure } from "@/components/ui/Reveal";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { useLocation, useSearchParams } from "react-router";
import { createPortal } from "react-dom";
import { Check, Copy, ImagePlus, Send, X } from "lucide-react";
import { adminAuth, adminDb } from "@/firebase/adminConfig";
import { getFeatureFlag, setFeatureFlag } from "@/hooks/useFeatureFlag";
import { useConfirm } from "@/hooks/useConfirm";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, FilterChips, LoadError, Notice, RowSkeletons, SearchField, StatStrip, Switch } from "@/components/staff/parts";
import { Drawer, IconButton, SettingCard, SettingRow, Tag, UnderlineTabs, tableHeadClass, tableRowClass } from "@/components/staff/kit";
import { CAPTION_LIMIT, NAME_ROOM, NAME_TAG, TEXT_LIMIT, postLength, postProblem, postToHtml, withName } from "@shared/telegramText";
import { TELEGRAM_BOT_URL } from "@/lib/links";
import { cn } from "@/lib/utils";
import { timeAgo } from "./format";
import { DirectMessageForm } from "./DirectMessage";
import type { RegisterRefresh, SectionProps } from "./types";

/**
 * Posts to every student who uses the Telegram bot (api/_lib/broadcast.ts,
 * through api/_lib/routes/botBroadcast.ts). A post goes to the admin's own
 * Telegram first; "Send to all" opens only for exactly what was tested.
 */

interface Audience { students: number; off: number; blocked: number; reach: number }

interface Progress { status: "sending" | "done"; total: number; sent: number; failed: number; blocked: number; skipped: number }

interface Sent extends Progress {
  id: string;
  text: string;
  hasPhoto: boolean;
  createdAt: number;
  finishedAt: number | null;
  active: boolean;
}

interface RunLine extends Partial<Progress> { final?: boolean; paused?: boolean; busy?: boolean; error?: string }

interface Photo { file: File; url: string }

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

async function api(body: Record<string, unknown>): Promise<Response> {
  const idToken = await adminAuth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Please sign in to the admin panel again.");
  return fetch("/api/bot-broadcast", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  });
}

async function errorOf(res: Response): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error ?? `Something went wrong (${res.status}).`;
}

/** Reads the server's progress, one JSON object per line, as it arrives. */
async function readLines(res: Response, onLine: (line: RunLine) => void): Promise<void> {
  if (!res.body) throw new Error("The server did not answer. Check the posts below in a minute.");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    let end: number;
    while ((end = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      if (line) onLine(JSON.parse(line) as RunLine);
    }
    if (done) break;
  }
  if (buffer.trim()) onLine(JSON.parse(buffer) as RunLine);
}

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Could not read the picture."));
    reader.readAsDataURL(file);
  });

const num = (n: number) => n.toLocaleString("en-US");

function countsLine(p: Progress): string {
  const parts = [`${num(p.sent)} sent`];
  if (p.blocked) parts.push(`${num(p.blocked)} blocked the bot`);
  if (p.failed) parts.push(`${num(p.failed)} failed`);
  if (p.skipped) parts.push(`${num(p.skipped)} skipped`);
  return parts.join(" · ");
}

function ProgressBar({ p }: { p: Progress }) {
  const done = p.sent + p.failed + p.blocked + p.skipped;
  const pct = p.total > 0 ? Math.min(100, Math.round((done / p.total) * 100)) : p.status === "done" ? 100 : 0;
  return (
    <div>
      <div
        className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]"
        role="progressbar"
        aria-label="Sending the post"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="h-full rounded-full bg-[var(--ink-blue-solid)] transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-sm tabular-nums text-[var(--text-secondary)]">
        {num(done)} of about {num(p.total)} students · {countsLine(p)}
      </p>
    </div>
  );
}

/** Stands in for a student's first name in the preview. */
const SAMPLE_NAME = "Aziza";

/** Roughly how Telegram shows the post; the test shows it exactly. */
function PostPreview({ text, photo, button }: { text: string; photo: Photo | null; button: { text: string; url: string } }) {
  const html = withName(postToHtml(text.trim()), SAMPLE_NAME);
  const empty = !html && !photo;
  const inline = "rounded-lg bg-white/75 p-2 text-center text-[13px] text-[var(--ad-tg-link)] dark:bg-white/10";
  return (
    <section aria-label="Preview in Telegram" className="sticky top-[72px] flex flex-col gap-2.5 rounded-xl bg-[var(--ad-tg-bg)] p-5">
      <span className="text-xs font-medium text-[var(--ad-text-3)]">Preview in Telegram</span>
      <div className="max-w-[420px] overflow-hidden rounded-[12px_12px_12px_4px] bg-[var(--bg-card)] shadow-[0_1px_1px_rgba(0,0,0,0.06)]">
        {photo && <img src={photo.url} alt="" className="block max-h-[320px] w-full object-cover" />}
        {empty ? (
          <p className="px-3 py-2.5 text-sm text-[var(--text-secondary)]">Your post shows here.</p>
        ) : html ? (
          // postToHtml escapes the text and only adds <b> and <i>.
          <p className="whitespace-pre-wrap break-words px-3 py-2.5 text-sm leading-[1.45] text-[var(--text-primary)]" dangerouslySetInnerHTML={{ __html: html }} />
        ) : null}
      </div>
      <div className="flex max-w-[420px] flex-col gap-1">
        {button.text.trim() && <div className={inline}>{button.text.trim()}</div>}
        <div className={inline}>🔕 Stop announcements</div>
      </div>
      <span className="text-xs text-[var(--ad-text-3)]">Students who pressed Stop or blocked the bot are skipped.</span>
    </section>
  );
}

/**
 * One of the bot's on/off switches, kept in config/featureFlags like the
 * site's other switches. `invert` is for a field that means "off" when true
 * (botChecksPaused), so an unset field is "on".
 */
function BotSwitch({
  flag,
  invert = false,
  title,
  label,
  description,
  meta,
}: {
  flag: "showTelegramBot" | "botChecksPaused";
  invert?: boolean;
  title: string;
  label: string;
  description: string;
  meta?: ReactNode;
}) {
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getFeatureFlag(flag, adminDb)
      .then((value) => setOn(invert ? !value : value))
      .catch((e) => {
        console.error(e);
        setError("Could not read this switch. Reload the page to try again.");
      });
  }, [flag, invert]);

  const toggle = async (next: boolean) => {
    setOn(next);
    setError("");
    try {
      await setFeatureFlag(flag, invert ? !next : next, adminDb);
    } catch (e) {
      console.error(e);
      setOn(!next);
      setError("Could not change it. Try again.");
    }
  };

  return (
    <SettingRow
      title={title}
      description={description}
      meta={error ? <span role="alert" className="text-[var(--ad-danger)]">{error}</span> : on === null ? <Figure loading>{null}</Figure> : meta}
      // Locked until the current setting is known, so it is never flipped blind.
      control={<Switch checked={on === true} onChange={toggle} disabled={on === null} label={label} />}
    />
  );
}

/** One student, as api/_lib/studentBot.ts listBotStudents sends it. */
interface BotStudent {
  telegramId: string;
  name: string;
  username: string;
  joinedAt: number;
  lastSeenAt: number | null;
  email: string | null;
  plan: string | null;
  connected: boolean;
  checks: number;
  freeReady: boolean;
  nextFreeAt: number | null;
  freeRule: "bot" | "site" | "plan";
  extraChecks: number;
  invitesThisMonth: number;
  invited: boolean;
  wordHour: number | null;
  reminders: boolean;
  announcements: boolean;
  blocked: boolean;
  writing: boolean;
}

type StudentFilter = "all" | "connected" | "not-connected" | "word" | "blocked";

const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const FREE_RULE: Record<BotStudent["freeRule"], string> = {
  bot: "1 every 30 days",
  site: "1 every 30 days, shared with the site",
  plan: "Uses the plan's reports",
};

const STUDENT_COLS = "grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_130px_110px_120px_40px]";

const statusOf = (s: BotStudent): { label: string; tone: "danger" | "success" | "neutral" } =>
  s.blocked ? { label: "Blocked the bot", tone: "danger" } : s.connected ? { label: "Connected", tone: "success" } : { label: "Not connected", tone: "neutral" };

const handleOf = (s: BotStudent) => (s.username ? `@${s.username} · ${s.telegramId}` : `ID ${s.telegramId}`);

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[var(--ad-row)] py-2.5 text-[13.5px] last:border-b-0">
      <dt className="shrink-0 text-[var(--text-secondary)]">{label}</dt>
      <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/** Copies a value to the clipboard and shows a tick for a moment. */
function CopyIdButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the ID is on screen to copy by hand.
    }
  };
  return (
    <>
    <button
      type="button"
      onClick={copy}
      title="Copy Telegram ID"
      className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--ad-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ink-blue)]"
    >
      {copied ? <Check className="size-[15px] text-[var(--ad-ok)]" aria-hidden="true" /> : <Copy className="size-[15px]" aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">{copied ? "Copied" : "Copy Telegram ID"}</span>
    </button>
    {copied && createPortal(
      <div
        role="status"
        className="pointer-events-none fixed bottom-6 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-2 rounded-xl bg-[var(--ds-ink,#16161d)] px-4 py-2.5 text-[14px] font-semibold text-white shadow-lg"
      >
        <Check className="size-4 text-[var(--ad-ok)]" aria-hidden="true" />
        Telegram ID copied
      </div>,
      document.body,
    )}
    </>
  );
}

/** Everything the bot knows about one student, and a box to write to them. */
function StudentDrawer({ student, onClose }: { student: BotStudent | null; onClose: () => void }) {
  const s = student;
  return (
    <Drawer open={!!s} onClose={onClose} title={s ? s.name || `ID ${s.telegramId}` : ""} width={460}>
      {s && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone={statusOf(s).tone}>{statusOf(s).label}</Tag>
            {s.writing && !s.blocked && <Tag tone="warning">Writing an essay now</Tag>}
            {s.username && (
              <a href={`https://t.me/${s.username}`} target="_blank" rel="noopener noreferrer" className="text-[13px] text-[var(--ink-blue)] hover:underline">
                @{s.username}
                <span className="sr-only"> (opens in Telegram)</span>
              </a>
            )}
          </div>
          <dl>
            <Detail label="Telegram ID">
              <span className="inline-flex items-center gap-2">
                <span className="tabular-nums">{s.telegramId}</span>
                <CopyIdButton value={String(s.telegramId)} />
              </span>
            </Detail>
            <Detail label="Site account">
              {s.connected ? (s.email ?? "Account not set up yet") : <span className="text-[var(--ad-faint)]">Not connected</span>}
            </Detail>
            {s.connected && <Detail label="Plan">{s.plan ? `${s.plan} plan` : "Free plan"}</Detail>}
            <Detail label="Essays checked in the bot"><span className="tabular-nums">{num(s.checks)}</span></Detail>
            <Detail label={s.freeRule === "plan" ? "Report" : "Free report"}>
              {s.freeReady ? <span className="font-medium text-[var(--ad-ok)]">Ready</span> : `Next ${s.nextFreeAt ? shortDate(s.nextFreeAt) : "—"}`}
              <span className="block text-xs text-[var(--ad-faint)]">{FREE_RULE[s.freeRule]}</span>
              {s.extraChecks > 0 && <span className="block text-xs text-[var(--ad-faint)]">+{s.extraChecks} extra from invites</span>}
            </Detail>
            {(s.invitesThisMonth > 0 || s.invited) && (
              <Detail label="Invites">
                {s.invitesThisMonth > 0 && <span className="block">Invited {s.invitesThisMonth} this month</span>}
                {s.invited && <span className="block">Came by invite</span>}
              </Detail>
            )}
            <Detail label="Daily practice">{s.wordHour === null ? "Off" : `${String(s.wordHour).padStart(2, "0")}:00`}</Detail>
            <Detail label="Free report back message">{s.reminders ? "On" : "Off"}</Detail>
            <Detail label="Your posts">{s.announcements ? "On" : "Off (pressed Stop)"}</Detail>
            <Detail label="Joined">{s.joinedAt ? timeAgo(new Date(s.joinedAt)) : "—"}</Detail>
            <Detail label="Last active">{s.lastSeenAt ? timeAgo(new Date(s.lastSeenAt)) : "—"}</Detail>
          </dl>
          {s.blocked ? (
            <p className="rounded-lg bg-[var(--ad-danger-bg)] px-3 py-2.5 text-[12.5px] text-[var(--ad-danger-strong)]">This student blocked the bot, so a message cannot reach them.</p>
          ) : (
            <div className="border-t border-[var(--ad-divider)] pt-4">
              <h3 className="mb-2 text-sm font-semibold">Write a message</h3>
              <DirectMessageForm key={s.telegramId} to={{ telegramId: s.telegramId }} who={s.name || `ID ${s.telegramId}`} />
            </div>
          )}
        </>
      )}
    </Drawer>
  );
}

/**
 * Everyone who uses the bot, newest first, with their site account, what they
 * did, their free checks and their message settings. Loaded once when the
 * section opens (a read per student), more on request.
 */
function StudentsTab({
  students,
  more,
  loading,
  failed,
  onReload,
  onMore,
}: {
  students: BotStudent[];
  more: boolean;
  loading: boolean;
  failed: boolean;
  onReload: () => void;
  onMore: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StudentFilter>("all");
  const searchRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => ({
    all: students.length,
    connected: students.filter((s) => s.connected).length,
    "not-connected": students.filter((s) => !s.connected).length,
    word: students.filter((s) => s.wordHour !== null).length,
    blocked: students.filter((s) => s.blocked).length,
  }), [students]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^@/, "");
    return students.filter((s) => {
      if (filter === "connected" && !s.connected) return false;
      if (filter === "not-connected" && s.connected) return false;
      if (filter === "word" && s.wordHour === null) return false;
      if (filter === "blocked" && !s.blocked) return false;
      if (!q) return true;
      return [s.name, s.username, s.email ?? "", s.telegramId].some((v) => v.toLowerCase().includes(q));
    });
  }, [students, search, filter]);

  const picked = students.find((s) => s.telegramId === selected) ?? null;

  return (
    <section className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
      <div className="flex flex-wrap items-center gap-2.5 px-4 py-3">
        <div className="w-[300px] max-w-full">
          <SearchField value={search} onChange={setSearch} placeholder="Name, @username, email or ID" label="Search students" inputRef={searchRef} />
        </div>
        <FilterChips
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { id: "all", label: "All", count: counts.all },
            { id: "connected", label: "Connected", count: counts.connected },
            { id: "not-connected", label: "Not connected", count: counts["not-connected"] },
            { id: "word", label: "Daily practice on", count: counts.word },
            { id: "blocked", label: "Blocked the bot", count: counts.blocked },
          ]}
        />
      </div>

      <Reveal loading={loading && !students.length}>{failed ? (
        <LoadError what="the students" onRetry={onReload} className="py-10" />
      ) : loading && !students.length ? (
        <RowSkeletons rows={5} />
      ) : !shown.length ? (
        <EmptyState icon={SendIcon} title={students.length ? "No students match" : "No students yet"}>
          {students.length ? "Try another search or filter." : "Students show here once they start the bot."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[780px]">
            <div role="row" className={cn(tableHeadClass, STUDENT_COLS)}>
              <span>Student</span><span>Site account</span><span>Status</span><span>Daily practice</span><span>Last active</span><span />
            </div>
            {shown.map((s) => {
              const st = statusOf(s);
              return (
                <div
                  key={s.telegramId}
                  role="row"
                  tabIndex={0}
                  aria-label={`Open ${s.name || s.telegramId}`}
                  onClick={() => setSelected(s.telegramId)}
                  onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) setSelected(s.telegramId); }}
                  className={cn(tableRowClass, STUDENT_COLS, "cursor-pointer focus-visible:bg-[var(--ad-row-hover)] focus-visible:outline-none")}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{s.name || "No name"}</span>
                    <span className="truncate text-xs text-[var(--ad-faint)]">{handleOf(s)}</span>
                  </span>
                  <span className={cn("truncate", !s.connected && "text-[var(--ad-faint)]")}>{s.connected ? (s.email ?? "Account not set up yet") : "Not connected"}</span>
                  <span><Tag tone={st.tone}>{st.label}</Tag></span>
                  <span className="font-mono text-[12.5px] text-[var(--ad-text-3)]">{s.wordHour === null ? "Off" : `${String(s.wordHour).padStart(2, "0")}:00`}</span>
                  <span className="text-[13px] text-[var(--text-secondary)]">{s.lastSeenAt ? timeAgo(new Date(s.lastSeenAt)) : "—"}</span>
                  <IconButton label={`Write a message to ${s.name || s.telegramId}`} onClick={() => setSelected(s.telegramId)}>
                    <Send size={16} strokeWidth={1.8} aria-hidden="true" />
                  </IconButton>
                </div>
              );
            })}
          </div>
        </div>
      )}</Reveal>
      {!failed && students.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-[12.5px] text-[var(--text-secondary)]">
          <span>Showing {shown.length} of {num(students.length)}{more ? "+" : ""} · newest first</span>
          {more && <Button variant="outline" size="sm" loading={loading} onClick={onMore}>Show more students</Button>}
        </div>
      )}
      <StudentDrawer student={picked} onClose={() => setSelected(null)} />
    </section>
  );
}

const SendIcon = Send;

/** The dashed box a picture is dropped on, or clicked to browse. */
function PhotoBox({ photo, busy, onFile, onClear }: { photo: Photo | null; busy: boolean; onFile: (f: File) => void; onClear: () => void }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f && !busy) onFile(f);
  };
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); if (!busy) setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cn("rounded-lg border border-dashed p-3.5 text-center text-[13px] text-[var(--text-secondary)] transition-colors", over ? "border-[var(--ink-blue)] bg-[var(--ad-tint)]" : "border-[var(--border-strong)]")}
    >
      <input
        ref={input}
        type="file"
        accept={PHOTO_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose a picture"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }}
      />
      {photo ? (
        <span className="flex flex-wrap items-center justify-center gap-2">
          <span className="min-w-0 truncate text-[var(--text-primary)]">{photo.file.name}</span>
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="text-[var(--ink-blue)] hover:underline disabled:opacity-60">Change</button>
          <button type="button" disabled={busy} onClick={onClear} className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--ad-danger)] disabled:opacity-60">
            <X size={13} aria-hidden="true" />Remove
          </button>
        </span>
      ) : (
        <span>
          <ImagePlus size={15} className="mr-1.5 inline align-[-3px]" aria-hidden="true" />
          Drop an image or{" "}
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="text-[var(--ink-blue)] hover:underline disabled:opacity-60">browse</button>
          {" "}· JPG, PNG, WebP up to 5 MB
        </span>
      )}
    </div>
  );
}

type Tab = "overview" | "students" | "post" | "history";
const isTab = (v: string | null): v is Tab => v === "overview" || v === "students" || v === "post" || v === "history";

export function TelegramBotSection({ registerRefresh, intent, clearIntent }: SectionProps & { registerRefresh: RegisterRefresh }) {
  const { confirm, dialog } = useConfirm();
  const [audience, setAudience] = useState<Audience | null>(null);
  const [recent, setRecent] = useState<Sent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [students, setStudents] = useState<BotStudent[]>([]);
  const [studentsMore, setStudentsMore] = useState(false);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsFailed, setStudentsFailed] = useState(false);

  // While this section is the one on screen, the tab is in the address (?tab=post), so a reload or a shared link opens it again.
  // The last tab is also kept here, for when the address has none.
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const onThisPage = pathname.endsWith("/telegram");
  const [lastTab, setLastTab] = useState<Tab>("overview");
  const urlTab = params.get("tab");
  const tab: Tab = onThisPage && isTab(urlTab) ? urlTab : lastTab;
  const writeTab = useCallback((t: Tab) => {
    const next = new URLSearchParams(params);
    if (t === "overview") next.delete("tab"); else next.set("tab", t);
    setParams(next, { replace: true });
  }, [params, setParams]);
  const setTab = useCallback((t: Tab) => {
    setLastTab(t);
    if (onThisPage) writeTab(t);
  }, [onThisPage, writeTab]);
  // Opened from another page (or Back/Forward) without a tab in the address: show the last one.
  useEffect(() => {
    if (onThisPage && !isTab(urlTab) && lastTab !== "overview") writeTab(lastTab);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onThisPage]);
  useEffect(() => {
    if (onThisPage && isTab(urlTab) && urlTab !== lastTab) setLastTab(urlTab);
  }, [onThisPage, urlTab, lastTab]);
  useEffect(() => {
    if (intent?.action === "new") { setTab("post"); clearIntent(); }
  }, [intent, clearIntent, setTab]);

  const [text, setText] = useState("");
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [button, setButton] = useState({ text: "", url: "" });
  const [testing, setTesting] = useState(false);
  /** What the last good test sent, and the picture's id on Telegram from it. */
  const [tested, setTested] = useState<{ sig: string; photoFileId: string | null } | null>(null);
  const [running, setRunning] = useState<{ id: string; progress: Progress } | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info" | "warning"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await api({ action: "overview" });
      if (!res.ok) throw new Error(await errorOf(res));
      const data = (await res.json()) as { audience: Audience; recent: Sent[] };
      setAudience(data.audience);
      setRecent(data.recent);
    } catch (e) {
      console.error(e);
      setLoadFailed(true);
    }
    setLoading(false);
  }, []);

  const loadStudents = useCallback(async (before?: number) => {
    setStudentsLoading(true);
    setStudentsFailed(false);
    try {
      const res = await api({ action: "students", before });
      if (!res.ok) throw new Error(await errorOf(res));
      const data = (await res.json()) as { students: BotStudent[]; more: boolean };
      setStudents((list) => (before === undefined ? data.students : [...list, ...data.students]));
      setStudentsMore(data.more);
    } catch (e) {
      console.error(e);
      setStudentsFailed(true);
    }
    setStudentsLoading(false);
  }, []);

  useEffect(() => { load(); loadStudents(); }, [load, loadStudents]);
  useEffect(() => registerRefresh("telegram", () => { void load(); void loadStudents(); }), [registerRefresh, load, loadStudents]);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const hasButton = Boolean(button.text.trim() || button.url.trim());
  const problem = postProblem({ text, button: hasButton ? button : null, hasPhoto: photo !== null });
  const limit = photo ? CAPTION_LIMIT : TEXT_LIMIT;
  const length = postLength(text.trim());
  const sig = useMemo(
    () => JSON.stringify({
      text: text.trim(),
      button: hasButton ? { text: button.text.trim(), url: button.url.trim() } : null,
      photo: photo ? `${photo.file.name}:${photo.file.size}:${photo.file.lastModified}` : null,
    }),
    [text, button, hasButton, photo],
  );
  const testedThis = tested?.sig === sig;
  const hasName = text.includes(NAME_TAG);

  /** Puts {name} where the cursor is (or over the selection), and keeps typing after it. */
  const insertName = () => {
    const el = textRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + NAME_TAG + text.slice(end));
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const at = start + NAME_TAG.length;
      el.setSelectionRange(at, at);
    });
  };
  const busy = testing || running !== null;
  const otherSending = recent.some((r) => r.status === "sending");

  const choosePhoto = (file: File) => {
    if (!PHOTO_TYPES.includes(file.type)) return setNotice({ tone: "error", text: "Choose a JPG, PNG or WebP picture." });
    if (file.size > MAX_PHOTO_BYTES) return setNotice({ tone: "error", text: "The picture is over 5 MB. Choose a smaller one." });
    setNotice(null);
    setPhoto({ file, url: URL.createObjectURL(file) });
  };

  const postBody = (photoFileId: string | null) => ({
    text: text.trim(),
    button: hasButton ? { text: button.text.trim(), url: button.url.trim() } : null,
    photoFileId,
  });

  const sendTest = async () => {
    if (problem) return setNotice({ tone: "error", text: problem });
    setTesting(true);
    setNotice(null);
    try {
      // The picture goes up with the test; everyone else gets it by the id Telegram gives back.
      const upload = photo ? { name: photo.file.name, type: photo.file.type, base64: await toBase64(photo.file) } : null;
      const res = await api({ action: "test", ...postBody(null), photo: upload });
      if (!res.ok) throw new Error(await errorOf(res));
      const data = (await res.json()) as { photoFileId: string | null; sentTo: number };
      setTested({ sig, photoFileId: data.photoFileId });
      setNotice({
        tone: "success",
        text: hasName
          ? "Sent to your Telegram, with your own first name in it. Each student gets theirs. Check how it looks, then send it to everyone."
          : "Sent to your Telegram. Check how it looks, then send it to everyone.",
      });
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    }
    setTesting(false);
  };

  const run = async (id: string, body: Record<string, unknown>, start: Progress) => {
    setRunning({ id, progress: start });
    setNotice(null);
    let last: RunLine = {};
    try {
      const res = await api(body);
      if (!res.ok) throw new Error(await errorOf(res));
      await readLines(res, (line) => {
        last = line;
        if (line.status) setRunning({ id, progress: { ...start, ...line } as Progress });
      });
      if (last.error) {
        setNotice({ tone: "error", text: last.error });
      } else if (last.busy) {
        setNotice({ tone: "info", text: "This post is already being sent. Its progress is below." });
      } else if (last.status === "done") {
        setNotice({ tone: "success", text: `Done. ${countsLine(last as Progress)}.` });
        return true;
      } else if (last.paused) {
        setNotice({ tone: "info", text: "Paused to stay within the server's time limit. The rest goes out by itself within the hour, or press Continue in Sent posts." });
      }
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
    } finally {
      setRunning(null);
      load();
    }
    return false;
  };

  const sendAll = async () => {
    if (!testedThis || !audience) return;
    const reach = audience.reach;
    const ok = await confirm(
      `This sends the post to about ${num(reach)} students on Telegram. A sent post can't be taken back.`,
      { title: "Send to all students?", confirmLabel: `Send to ${num(reach)} students` },
    );
    if (!ok) return;
    const id = crypto.randomUUID().replace(/-/g, "");
    const finished = await run(
      id,
      { action: "send", id, ...postBody(tested?.photoFileId ?? null) },
      { status: "sending", total: reach, sent: 0, failed: 0, blocked: 0, skipped: 0 },
    );
    if (finished) {
      setText("");
      setPhoto(null);
      setButton({ text: "", url: "" });
      setTested(null);
    }
  };

  const carryOn = (s: Sent) => run(s.id, { action: "continue", id: s.id }, s);

  const linked = students.filter((s) => s.connected).length;
  const studentTotal = audience?.students;
  const blockedPct = audience && audience.students > 0 ? Math.round((audience.blocked / audience.students) * 100) : 0;

  return (
    <div className="admin-page">
      {dialog}
      <PageHeading
        tone="mint"
        art={phoneArt}
        title="Telegram bot"
        description={
          <>
            Send posts to students through{" "}
            <a href={TELEGRAM_BOT_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-inherit underline">@writeready_student_bot</a>.
          </>
        }
        actions={<Button onClick={() => setTab("post")}>New post</Button>}
      />

      <UnderlineTabs<Tab>
        label="Telegram bot"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "students", label: "Students", count: studentTotal !== undefined ? num(studentTotal) : "" },
          { id: "post", label: "New post" },
          { id: "history", label: "Sent posts", count: recent.length || "" },
        ]}
      />

      {tab === "overview" && (
        <>
          {loadFailed ? (
            <LoadError what="the bot's numbers" onRetry={load} />
          ) : (
            <StatStrip
              minCell={180}
              items={[
                { label: "Students on the bot", value: <Figure loading={!audience}>{audience && num(audience.students)}</Figure>, hint: studentsLoading && !students.length ? undefined : `${num(linked)}${studentsMore ? "+" : ""} linked to a site account` },
                { label: "A post reaches", value: <Figure loading={!audience}>{audience && num(audience.reach)}</Figure>, hint: "after skips and blocks" },
                { label: "Turned posts off", value: <Figure loading={!audience}>{audience && num(audience.off)}</Figure>, hint: "pressed Stop" },
                { label: "Blocked the bot", value: <Figure loading={!audience}>{audience && num(audience.blocked)}</Figure>, hint: audience ? `${blockedPct}% of students` : undefined },
              ]}
            />
          )}
          <SettingCard>
            {/* Whether the site shows the bot (useShowTelegramBot); visitors get it
                with the maintenance status (api/maintenance.ts), no extra read. */}
            <BotSwitch
              flag="showTelegramBot"
              title="Show the bot on the site"
              label="Show the Telegram bot on the site"
              description="Links to the bot appear on the home page, footer, sidebar and dashboard."
              meta={<>The bot works either way for anyone who already has it. Visitors see the change the next time they open the site. To look first, add <code className="rounded bg-[var(--ad-row)] px-1 font-mono text-xs">?preview=telegramBot</code> to the site's address.</>}
            />
            {/* Whether students can check essays in the bot (checksOpen in api/_lib/studentBot.ts). */}
            <BotSwitch
              flag="botChecksPaused"
              invert
              title="Essay checks in the bot"
              label="Let students check essays in the bot"
              description="When off, students are told checks are paused. Their free reports are kept. Daily practice and posts keep working."
              meta="Takes effect within a minute."
            />
          </SettingCard>
        </>
      )}

      {tab === "students" && (
        <StudentsTab
          students={students}
          more={studentsMore}
          loading={studentsLoading}
          failed={studentsFailed}
          onReload={() => void loadStudents()}
          onMore={() => void loadStudents(students.length ? students[students.length - 1].joinedAt : undefined)}
        />
      )}

      {tab === "post" && (
        <div className="grid items-start gap-5 min-[1000px]:grid-cols-2">
          <section className="flex flex-col rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
            <form
              id="tg-post-form"
              className="flex flex-col gap-4 p-5"
              onSubmit={(e) => {
                e.preventDefault();
                sendTest();
              }}
            >
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="tg-post-text" className="text-[13px] font-medium">Text</label>
                  <button
                    type="button"
                    onClick={insertName}
                    disabled={busy}
                    className="rounded-md border border-[var(--ad-input)] bg-[var(--bg-card)] px-2 py-[3px] text-xs transition-colors hover:bg-[var(--ad-row-hover)] disabled:opacity-60"
                  >
                    + Student's name
                  </button>
                </div>
                <Textarea
                  ref={textRef}
                  id="tg-post-text"
                  name="tg-post-text"
                  rows={7}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  disabled={busy}
                  placeholder="New on WriteReady: …"
                  className="text-sm leading-normal"
                />
                <div className="flex justify-between gap-3 text-xs text-[var(--ad-faint)]">
                  <span>
                    **bold** and _italic_ work. Links work as they are.
                    {hasName && ` Each ${NAME_TAG} counts as ${NAME_ROOM} characters, room for a long name.`}
                  </span>
                  <span className={cn("shrink-0 font-mono", length > limit && "font-medium text-[var(--ad-danger)]")}>{num(length)} / {num(limit)}</span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium">Picture <span className="font-normal text-[var(--ad-faint)]">optional</span></span>
                <PhotoBox photo={photo} busy={busy} onFile={choosePhoto} onClear={() => setPhoto(null)} />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Button text" htmlFor="tg-post-button">
                  <Input
                    id="tg-post-button"
                    name="tg-post-button"
                    autoComplete="off"
                    value={button.text}
                    onChange={(e) => setButton((b) => ({ ...b, text: e.target.value }))}
                    disabled={busy}
                    placeholder="Open WriteReady"
                  />
                </Field>
                <Field label="Button link" htmlFor="tg-post-link">
                  <Input
                    id="tg-post-link"
                    name="tg-post-link"
                    type="url"
                    inputMode="url"
                    autoComplete="off"
                    spellCheck={false}
                    value={button.url}
                    onChange={(e) => setButton((b) => ({ ...b, url: e.target.value }))}
                    disabled={busy}
                    placeholder="https://www.writeready.uz"
                  />
                </Field>
              </div>

              {(text.trim() || photo || hasButton) && problem && <Notice tone="warning">{problem}</Notice>}
              {running && (
                <div role="status" aria-live="polite" className="flex flex-col gap-2">
                  <p className="text-sm font-medium">Sending… Keep this page open to watch. If you close it, the rest goes out within the hour.</p>
                  <ProgressBar p={running.progress} />
                </div>
              )}
              {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
            </form>

            <div className="flex flex-wrap items-center gap-2.5 rounded-b-xl border-t border-[var(--ad-divider)] bg-[var(--ad-surface)] px-5 py-3.5">
              <span className="min-w-[160px] flex-1 text-[12.5px] text-[var(--text-secondary)]">
                {otherSending
                  ? "Another post is still being sent. Wait for it to finish, or continue it in Sent posts."
                  : testedThis
                    ? "Test sent. Check it in Telegram, then send to everyone."
                    : "Send a test first. A sent post can't be taken back."}
              </span>
              <Button type="submit" form="tg-post-form" variant="outline" loading={testing} disabled={busy || problem !== null}>
                1. {testedThis ? "Send test again" : "Send test to me"}
              </Button>
              <Button type="button" onClick={sendAll} disabled={busy || !testedThis || !audience || otherSending} className="disabled:bg-[var(--ad-soft-2)] disabled:opacity-100 disabled:cursor-not-allowed">
                2. {audience ? `Send to ${num(audience.reach)} students` : "Send to all students"}
              </Button>
            </div>
          </section>

          <PostPreview text={text} photo={photo} button={button} />
        </div>
      )}

      {tab === "history" && (
        <section className="overflow-hidden rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)]">
          <Reveal loading={loading && !recent.length}>{loading && !recent.length ? (
            <RowSkeletons rows={3} />
          ) : loadFailed && !recent.length ? (
            <LoadError what="the sent posts" onRetry={load} className="py-10" />
          ) : !recent.length ? (
            <EmptyState icon={SendIcon} title="No posts yet">
              Posts you send to the bot's students show here, with how many got each one.
            </EmptyState>
          ) : (
            recent.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--ad-row)] px-5 py-4 last:border-b-0">
                <div className="flex min-w-[240px] flex-1 flex-col gap-1">
                  <span className="truncate text-[13.5px]">
                    {s.hasPhoto && <span aria-label="With a picture">🖼️ </span>}
                    {s.text || <span className="text-[var(--text-secondary)]">(Picture only)</span>}
                  </span>
                  <span className="text-xs text-[var(--ad-faint)]">
                    {timeAgo(new Date(s.createdAt))}
                    {s.status === "sending" && ` · ${s.active ? "sending now" : "paused"}`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] tabular-nums text-[var(--ad-text-3)]">
                  <span><b className="font-semibold text-[var(--text-primary)]">{num(s.sent)}</b> delivered</span>
                  <span>{num(s.blocked)} blocked</span>
                  <span>{num(s.skipped)} skipped</span>
                  {s.failed > 0 && <span className="text-[var(--ad-danger-strong)]">{num(s.failed)} failed</span>}
                </div>
                {s.status === "sending" && !s.active && (
                  <Button variant="outline" size="sm" onClick={() => carryOn(s)} disabled={busy}>Continue</Button>
                )}
              </div>
            ))
          )}</Reveal>
        </section>
      )}
    </div>
  );
}
