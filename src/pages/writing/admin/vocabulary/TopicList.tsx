import wordsArt from "@/assets/people/words.svg";
import { Reveal } from "@/components/ui/Reveal";
import { useDragLift } from "@/hooks/useDragLift";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useNavigate } from "react-router";
import { BookOpen, Check, ChevronRight, ExternalLink, GripVertical, Loader2, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { EmptyState, FilterChips, LoadError, Notice, PageHeading, Pager, RowSkeletons, SearchField, StatStrip } from "@/components/staff/parts";
import { TELEGRAM_BOT_URL } from "@/lib/links";
import type { Topic } from "@shared/vocab/model";
import { timeAgo } from "../format";
import { useVocabApi, type TopicList as TopicListData } from "./api";
import { NewTopicDialog } from "./NewTopicDialog";
import { Card, StatusPill } from "./ui";

type Filter = "all" | "published" | "draft";

const PAGE_SIZE = 10;

/** Drag handle, cover, topic, four counts, article, status, updated, chevron: the design's columns. */
const ROW_GRID = "grid grid-cols-[28px_56px_minmax(0,2fr)_repeat(4,minmax(0,1fr))_88px_110px_110px_24px] items-center gap-3.5 px-5";

export function TopicThumb({ topic, className }: { topic: Pick<Topic, "tint" | "cover_image_url">; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-[10px]", className)} style={{ background: topic.tint }}>
      {topic.cover_image_url && <img src={topic.cover_image_url} alt="" className="size-full object-cover" loading="lazy" decoding="async" />}
    </div>
  );
}

export function TopicList() {
  const api = useVocabApi();
  const navigate = useNavigate();
  const [data, setData] = useState<TopicListData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setData(await api.listTopics());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [api]);
  useEffect(() => { void load(); }, [load]);

  const topics = useMemo(() => data?.topics ?? [], [data]);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return topics.filter((t) =>
      (!needle || t.name.toLowerCase().includes(needle) || t.description.toLowerCase().includes(needle))
      && (filter === "all" || t.status === filter));
  }, [topics, q, filter]);

  // Ten topics at a time. A new search or filter starts again at the first page, and deleting the last row of a page steps back.
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [q, filter]);
  const lastPage = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const shown = useMemo(() => rows.slice((Math.min(page, lastPage) - 1) * PAGE_SIZE, Math.min(page, lastPage) * PAGE_SIZE), [rows, page, lastPage]);
  const goToPage = (n: number) => { setPage(n); window.scrollTo({ top: 0, left: 0, behavior: "instant" }); };

  // Drag and drop moves a topic among all of them, so it is only on while every topic is shown.
  const [reordering, setReordering] = useState(false);
  const canDrag = !q.trim() && filter === "all" && topics.length > 1 && !reordering;
  const [dragId, setDragId] = useState<string | null>(null);
  const lift = useDragLift();

  const drop = async (targetId: string) => {
    const from = topics.findIndex((t) => t.id === dragId);
    const to = topics.findIndex((t) => t.id === targetId);
    setDragId(null);
    if (from < 0 || to < 0 || from === to || !data) return;
    const next = topics.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    const before = data;
    setData({ ...data, topics: next.map((t, i) => ({ ...t, order: i + 1 })) });
    setReordering(true);
    try {
      await api.reorderTopics(next.map((t) => t.id));
      setNotice({ tone: "success", text: "New order saved. The app shows topics in this order." });
    } catch (e) {
      setData(before);
      setNotice({ tone: "error", text: `The order was not saved: ${(e as Error).message}` });
    } finally {
      setReordering(false);
    }
  };

  const counts = { all: topics.length, published: topics.filter((t) => t.status === "published").length, draft: 0 };
  counts.draft = counts.all - counts.published;
  const totals = data?.totals;

  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:px-11">
      <PageHeading
        tone="lilac"
        art={wordsArt}
        title="Vocabulary"
        description="Topics, words and exercises shown in the Telegram mini app."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={TELEGRAM_BOT_URL} target="_blank" rel="noopener noreferrer" title="Opens the bot in Telegram. Only published topics are shown there.">
                Preview in app
                <ExternalLink aria-hidden="true" />
              </a>
            </Button>
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              New topic
            </Button>
          </>
        }
      />

      {notice && <Notice tone={notice.tone} className="mb-4">{notice.text}</Notice>}
      {!!data?.legacy.length && (
        <Notice tone="warning" className="mb-4">
          {data.legacy.length === 1 ? "1 topic is" : `${data.legacy.length} topics are`} still in the old format and not listed here ({data.legacy.join(", ")}).
          Run <code className="font-mono">scripts/migrate-vocab.ts</code> to move {data.legacy.length === 1 ? "it" : "them"}.
        </Notice>
      )}

      <StatStrip
        className="mb-6"
        items={[
          { label: "Topics", value: totals?.topics ?? "–" },
          { label: "Words", value: totals?.words ?? "–" },
          { label: "ABC questions", value: totals?.abc ?? "–" },
          { label: "Exam questions", value: totals?.exam ?? "–" },
        ]}
      />

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--border-color)] px-5 py-4">
          <div className="w-full max-w-[360px] basis-full sm:flex-1 sm:basis-0">
            <SearchField value={q} onChange={setQ} placeholder="Search topics" label="Search topics" inputRef={searchRef} />
          </div>
          <FilterChips
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[
              { id: "all", label: "All", count: counts.all },
              { id: "published", label: "Published", count: counts.published },
              { id: "draft", label: "Draft", count: counts.draft },
            ]}
          />
          <div className="flex-1" />
          <p className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]" aria-live="polite">
            {reordering && <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {reordering ? "Saving order…" : canDrag || topics.length < 2 ? "Drag rows to change order in the app" : "Clear the search and pick All to drag rows"}
          </p>
        </div>

        <Reveal loading={loading && !data}>{failed ? (
          <LoadError what="the topics" onRetry={load} />
        ) : loading && !data ? (
          <RowSkeletons rows={5} />
        ) : topics.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No topics yet"
            action={<Button onClick={() => setCreating(true)}><Plus aria-hidden="true" />New topic</Button>}
          >
            Make the first topic, then add its words, ABC questions, a story and an exam question.
          </EmptyState>
        ) : rows.length === 0 ? (
          <EmptyState icon={BookOpen} title="No topics match">Try another word, or pick All.</EmptyState>
        ) : (
          <div role="table" onDragEnter={(e) => { if (dragId) e.preventDefault(); }} onDragOver={(e) => { if (dragId) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); const to = lift.finish(); if (to) void drop(to); else setDragId(null); }} aria-label="Topics" aria-busy={reordering || undefined} className={cn("transition-opacity", reordering && "pointer-events-none opacity-60")}>
            <div role="row" className={cn(ROW_GRID, "border-b border-[var(--border-color)] py-2.5 text-xs font-semibold text-[var(--text-secondary)]")}>
              <span role="columnheader"><span className="sr-only">Move</span></span>
              <span role="columnheader"><span className="sr-only">Cover</span></span>
              <span role="columnheader">Topic</span>
              <span role="columnheader">Words</span>
              <span role="columnheader">ABC</span>
              <span role="columnheader">Stories</span>
              <span role="columnheader">Exam</span>
              <span role="columnheader">Article</span>
              <span role="columnheader">Status</span>
              <span role="columnheader">Updated</span>
              <span role="columnheader"><span className="sr-only">Open</span></span>
            </div>
            {shown.map((t) => (
              <div
                key={t.id}
                role="row"
                tabIndex={0}
                aria-label={`Open ${t.name}`}
                onClick={() => navigate(`/admin/vocabulary/${t.id}`)}
                onKeyDown={(e) => { if (e.key === "Enter") navigate(`/admin/vocabulary/${t.id}`); }}
                draggable={canDrag}
                data-drag-id={t.id}
                onDragStart={(e: DragEvent<HTMLDivElement>) => { setDragId(t.id); e.dataTransfer.effectAllowed = "move"; lift.start(e, e.currentTarget.parentElement!); }}
                onDragEnd={() => { lift.cancel(); setDragId(null); }}
                className={cn(
                  ROW_GRID,
                  "cursor-pointer border-b border-[var(--border-color)] py-3 last:border-b-0 hover:bg-[var(--bg-subtle)] focus-visible:bg-[var(--bg-subtle)] focus-visible:outline-none",
                )}
              >
                <span role="cell" className={cn("text-[var(--text-secondary)]", canDrag ? "cursor-grab opacity-60" : "opacity-25")} aria-hidden="true">
                  <GripVertical size={16} />
                </span>
                <span role="cell"><TopicThumb topic={t} className="h-[42px] w-14" /></span>
                <span role="cell" className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-[15px] font-bold text-[var(--text-primary)]">{t.name}</span>
                  {t.description && <span className="truncate text-xs text-[var(--text-secondary)]">{t.description}</span>}
                </span>
                <Count n={t.counts.words} />
                <Count n={t.counts.abc} />
                <Count n={t.counts.stories} />
                <Count n={t.counts.exam} />
                <span role="cell"><ArticleMark has={t.has_article} /></span>
                <span role="cell"><StatusPill published={t.status === "published"} /></span>
                <span role="cell" className="text-[13px] text-[var(--text-secondary)]">{timeAgo(t.updated_at)}</span>
                <span role="cell" aria-hidden="true" className="text-[var(--text-secondary)]"><ChevronRight size={16} /></span>
              </div>
            ))}
          </div>
        )}</Reveal>
        {!failed && rows.length > 0 && <Pager page={Math.min(page, lastPage)} pageSize={PAGE_SIZE} total={rows.length} onPage={goToPage} />}
      </Card>

      <NewTopicDialog
        open={creating}
        onOpenChange={setCreating}
        nextOrder={topics.length + 1}
        onCreated={(t) => navigate(`/admin/vocabulary/${t.id}`)}
      />
    </div>
  );
}

function ArticleMark({ has }: { has: boolean }) {
  return has ? (
    <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-emerald-700 dark:text-emerald-400"><Check size={14} aria-hidden="true" />Yes</span>
  ) : (
    <span className="text-[13px] text-[var(--text-secondary)] opacity-70">No</span>
  );
}

function Count({ n }: { n: number }) {
  return <span role="cell" className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">{n}</span>;
}
