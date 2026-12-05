import { useEffect } from "react";
import { Link } from "react-router";
import { Layout } from "@/components/layout/Layout";
import { FaqAccordion, FaqAnswerStyles } from "@/components/ui/FaqAccordion";
import { GROUPS } from "@/lib/faq";
import { LEGAL, TELEGRAM_CONTACT_URL } from "@/lib/legal";

export function FaqPage() {
  useEffect(() => {
    document.title = `IELTS Writing Feedback FAQ | ${LEGAL.service}`;
  }, []);

  return (
    <Layout>
      {/* The FAQPage structured data is in the page's own HTML (scripts/lib/publicPageContent.tsx), once. */}
      <div className="mx-auto w-full max-w-[760px] px-6 py-12">
        <header>
          <h1 className="m-0 font-display text-[clamp(2.25rem,5vw,3.5rem)] font-extrabold leading-[1.05] tracking-[-0.035em] text-balance text-[var(--text-primary)]">
            Questions and answers
          </h1>
          <p className="mt-3 text-[1.0625rem] leading-[1.75] text-[var(--text-secondary)]">
            What WriteReady does, what it costs, and what the AI feedback is worth. Anything missing?{" "}
            <a href={TELEGRAM_CONTACT_URL} target="_blank" rel="noopener noreferrer" className="text-[var(--ink-blue)]">
              Ask us on Telegram
            </a>
            .
          </p>
        </header>

        {GROUPS.map((group) => (
          <section key={group.title} className="mt-12">
            <h2 className="m-0 font-display text-[1.625rem] font-extrabold leading-tight tracking-[-0.03em] text-[var(--text-primary)]">{group.title}</h2>

            <FaqAccordion items={group.items} className="mt-3" />
          </section>
        ))}

        <p className="mt-10 text-sm text-[var(--text-secondary)]">
          See also the <Link to="/terms">Terms of Service</Link> and the <Link to="/privacy">Privacy Policy</Link>.
        </p>
      </div>

      <FaqAnswerStyles />
    </Layout>
  );
}
