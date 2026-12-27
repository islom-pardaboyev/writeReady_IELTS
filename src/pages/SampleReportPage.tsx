import { PageBanner } from '@/components/ui/PageBanner';
import compareArt from '@/assets/people/compare.svg';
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

      <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6">
        <PageBanner
          tone="amber"
          art={compareArt}
          title="Example"
          accent="report"
          actions={
            <Link
              to="/writing/mock"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#14132b] px-6 text-[15px] font-bold text-white no-underline transition-transform hover:-translate-y-0.5 hover:text-white hover:no-underline focus-ring-ds motion-reduce:transform-none"
            >
              Write your own essay
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          }
        >
          This essay and its bands are made up to show what you get. Click through the tabs, then write your own essay.
        </PageBanner>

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
