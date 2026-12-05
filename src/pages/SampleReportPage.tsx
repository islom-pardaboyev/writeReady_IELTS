import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { FeedbackReport } from '@/components/report/FeedbackReport';
import type { WordCheck } from '@/components/report/PracticeTab';
import { SAMPLE_ESSAY, SAMPLE_FEEDBACK, SAMPLE_QUESTION } from '@/components/report/sampleReport';

// /sample-report: the feedback report for one made-up essay, open to anyone.
// Nothing is sent or saved and no AI runs. The word check is a plain local
// check, so the page works the same with or without an account.

async function checkSampleWord(word: string, sentence: string): Promise<WordCheck> {
  const root = word.split(' ')[0].toLowerCase().slice(0, 4);
  if (!sentence.toLowerCase().includes(root)) return { ok: false, msg: `Include "${word}" in your sentence.` };
  return { ok: true, msg: 'The word fits. This sample checks the word only; your own report checks the whole sentence with AI.' };
}

export function SampleReportPage() {
  return (
    <div className="min-h-screen bg-ds-bg text-ds-ink">
      <Header />

      <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pb-16 pt-28 sm:px-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-ds-border bg-ds-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="m-0 text-xs font-semibold uppercase tracking-wider text-ds-muted">Example report</p>
            <p className="m-0 text-[15px] leading-relaxed text-ds-ink-2">
              This essay and its bands are made up to show what you get. Click through the tabs, then write your own essay.
            </p>
          </div>
          <Link
            to="/writing/mock"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-ds-primary px-5 text-[15px] font-bold text-white no-underline transition-colors hover:bg-ds-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary focus-visible:ring-offset-2"
          >
            Write your own essay
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <FeedbackReport
          sample
          feedback={SAMPLE_FEEDBACK}
          essay={SAMPLE_ESSAY}
          question={SAMPLE_QUESTION}
          task1={false}
          fixesKey="writeready.sample.fixes"
          stateKey="writeready.sample.report"
          compare={null}
          ratingId="sample-report"
          onCheckWord={checkSampleWord}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
