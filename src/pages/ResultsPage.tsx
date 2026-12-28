import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Layout } from '@/components/layout/Layout';
import { CharacterNote } from '@/components/ui/CharacterNote';
import cuteArt from '@/assets/people/cute.svg';
import concernedArt from '@/assets/people/concerned.svg';
import { ResultsStripView } from '@/components/results/ResultsStrip';
import { getPublicResults } from '@/firebase/studentResults';
import type { StudentResult } from '@/lib/studentResults';
import { LEGAL } from '@/lib/legal';
import { SkeletonSwap } from '@/components/ui/SkeletonSwap';

/** /results: every student result the admin has switched on, newest first. */
export function ResultsPage() {
  const [results, setResults] = useState<StudentResult[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    document.title = `Our Students' IELTS Results | ${LEGAL.service}`;
    let cancelled = false;
    getPublicResults()
      .then((all) => { if (!cancelled) setResults(all); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, []);

  return (
    <Layout>
      {failed ? (
        <Message art={concernedArt} field="bg-field-amber" title="The results did not load" action={<button type="button" onClick={() => window.location.reload()} className={ACTION}>Try again</button>}>
          Check your connection, then try again.
        </Message>
      ) : (
      <SkeletonSwap
        loading={results === null}
        skeleton={
          <div className="px-4 py-8 sm:px-6 lg:py-12" aria-busy="true" aria-label="Loading results">
            <div className="mx-auto h-[640px] max-w-[1232px] animate-pulse rounded-[36px] bg-[var(--bg-subtle)] motion-reduce:animate-none" />
          </div>
        }
      >
      {results === null ? null : results.length === 0 ? (
        <Message art={cuteArt} title="No results here yet" action={<Link to="/" className={ACTION}>Back to the home page</Link>}>
          When a student shares an IELTS score, it shows on this page.
        </Message>
      ) : (
        <ResultsStripView results={results} page />
      )}
      </SkeletonSwap>
      )}
    </Layout>
  );
}

const ACTION = 'inline-flex h-11 cursor-pointer items-center justify-center rounded-full border-0 bg-[var(--ink-blue-solid)] px-6 font-[inherit] text-[15px] font-bold text-white no-underline hover:no-underline focus-ring';

function Message({ art, field, title, action, children }: { art: string; field?: 'bg-field-amber'; title: string; action: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[960px] px-4 py-12 sm:px-6">
      <h1 className="m-0 text-center font-display text-[clamp(2.25rem,5vw,3.5rem)] font-extrabold leading-[1.05] tracking-[-0.035em] text-[var(--text-primary)]">
        Our students' results
      </h1>
      <CharacterNote art={art} field={field} title={title} action={action} className="mt-8">{children}</CharacterNote>
    </div>
  );
}
