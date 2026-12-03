import { CARD, OUTLINE_BTN, SectionHead, SegmentedPick, TextLink } from './ui';
import { wordCount, type ReportSentence } from './model';
import type { useSpelling } from './spelling';

// Spelling is checked by LanguageTool (the free public API), as the old
// Spelling tab did, but only its spelling and mixed-up-word findings are
// listed: grammar is the Grammar tab's job. It runs once, when the student
// first opens the tab, so nothing is sent until they look.

export function SpellingTab({ essay, spelling, sentences, onShow }: {
  essay: string;
  spelling: ReturnType<typeof useSpelling>;
  sentences: ReportSentence[];
  onShow: (i: number) => void;
}) {
  const total = wordCount(essay);
  const { status, matches, lang, run } = spelling;
  const wrong = matches.length;
  const sentenceAt = (offset: number) => sentences.find((s) => s.at && s.at[0] <= offset && offset < s.at[1])?.i ?? -1;
  const head =
    status === 'done' ? `${Math.max(0, total - wrong)} of ${total} words spelled correctly`
    : status === 'error' ? 'Spelling check unavailable'
    : 'Checking your spelling…';
  const sub =
    status === 'done' ? (wrong === 0 ? 'No spelling mistakes or mixed-up words.' : `${wrong} word${wrong === 1 ? '' : 's'} to fix: typos and words that sound the same.`)
    : status === 'error' ? 'The spelling checker could not be reached. Check your connection and try again.'
    : 'Looking for typos and mixed-up words.';

  return (
    <div id="fr-panel-spelling" role="tabpanel" aria-labelledby="fr-tab-spelling" className={`${CARD} flex flex-col gap-4 p-6`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-[1_1_260px]" aria-live="polite">
          <SectionHead title={head} sub={sub} />
        </div>
        <SegmentedPick
          label="English spelling"
          value={lang}
          onChange={(l) => { if (l !== lang) void run(l); }}
          options={[{ value: 'en-GB', label: 'British' }, { value: 'en-US', label: 'American' }]}
        />
      </div>
      {status === 'loading' || status === 'idle' ? (
        <div className="flex flex-col gap-3 border-t border-ds-border-soft pt-4" aria-hidden>
          <span className="block h-4 w-2/3 animate-pulse rounded bg-ds-track motion-reduce:animate-none" />
          <span className="block h-4 w-1/2 animate-pulse rounded bg-ds-track motion-reduce:animate-none" />
        </div>
      ) : status === 'error' ? (
        <div className="border-t border-ds-border-soft pt-4">
          <button type="button" onClick={() => void run(lang)} className={`${OUTLINE_BTN} h-9`}>Try again</button>
        </div>
      ) : (
        matches.map((m, k) => {
          const word = essay.slice(m.offset, m.offset + m.length);
          const fix = m.replacements[0]?.value ?? '';
          const ctx = m.context;
          const before = ctx ? ctx.text.slice(0, ctx.offset) : '';
          const after = ctx ? ctx.text.slice(ctx.offset + ctx.length) : '';
          const at = sentenceAt(m.offset);
          return (
            <div key={k} className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-ds-border-soft pt-4">
              <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
                <span className="text-[15px] font-semibold text-ds-ink">{fix ? `${word} → ${fix}` : word}</span>
                <span className="text-[14px] leading-[1.5] text-ds-muted">{m.message}</span>
              </div>
              <div className="min-w-0 flex-[1_1_260px] text-[15px] leading-[1.6] text-ds-ink-2">
                {before && <>{before.startsWith('...') ? '' : '…'}{before}</>}
                <span className="rounded-[6px] bg-ds-danger-bg px-1.5 py-0.5 text-ds-danger-text line-through">{word}</span>
                {fix && <> <span className="rounded-[6px] bg-ds-success-bg px-1.5 py-0.5 font-semibold text-ds-success-text">{fix}</span></>}
                {after && <>{after}{after.endsWith('...') ? '' : '…'}</>}
              </div>
              {at >= 0 && <TextLink onClick={() => onShow(at)} />}
            </div>
          );
        })
      )}
      {status === 'done' && (
        <p className="m-0 border-t border-ds-border-soft pt-3 text-[12px] text-ds-faint">
          Checked with LanguageTool ({lang === 'en-GB' ? 'British' : 'American'} spelling).
        </p>
      )}
    </div>
  );
}
