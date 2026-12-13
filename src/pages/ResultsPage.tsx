import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Layout } from '@/components/layout/Layout';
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
        <Message>The results could not be loaded. Refresh the page to try again.</Message>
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
        <Message>
          No results here yet. <Link to="/" className="text-[var(--ink-blue)]">Back to the home page</Link>
        </Message>
      ) : (
        <ResultsStripView results={results} page />
      )}
      </SkeletonSwap>
      )}
    </Layout>
  );
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[960px] px-4 py-12 sm:px-6">
      <h1 className="m-0 font-display text-[clamp(2.25rem,5vw,3.5rem)] font-extrabold leading-[1.05] tracking-[-0.035em] text-[var(--text-primary)]">
        Our students' results
      </h1>
      <p className="mt-4 text-[var(--text-secondary)]">{children}</p>
    </div>
  );
}
