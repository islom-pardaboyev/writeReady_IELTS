import type { ReactNode } from "react";
import { Link } from "react-router";
import { PLAN_INFO } from "@/lib/plans";
import { LEGAL, TELEGRAM_CONTACT_URL } from "@/lib/legal";
import { FREE_EVERY_DAYS } from "@/lib/freeAllowance";
import { CALIBRATION } from "@/lib/calibration";

/**
 * Every question the site answers, in one place, so the short list on the home
 * page and the full page at /faq can never tell people different things.
 *
 * `plain` repeats the answer as text with no markup: it is what goes into the
 * FAQPage structured data for search engines, which cannot read JSX.
 */
export interface Qa {
  q: string;
  /** Kept as plain text as well, so search engines get the same answer the reader sees. */
  plain: string;
  /** Shown in the short list on the home page as well as on /faq. */
  home?: boolean;
  a: ReactNode;
}

interface Group {
  title: string;
  items: Qa[];
}

const uzs = (n: number) => `${n.toLocaleString("en-US")} UZS`;

export const GROUPS: Group[] = [
  {
    title: "Getting started",
    items: [
      {
        q: "What is WriteReady?",
        plain:
          "WriteReady is an IELTS Writing practice site. You get exam-style Task 1 and Task 2 prompts, a place to write, and AI feedback on what you wrote: sentence-by-sentence notes, vocabulary suggestions with Uzbek meanings, and an estimated band score against the four IELTS criteria.",
        a: (
          <>
            An IELTS Writing practice site. You get exam-style Task 1 and Task 2 prompts, a place to write, and AI
            feedback on what you wrote: sentence-by-sentence notes, vocabulary suggestions with Uzbek meanings, and an
            estimated band score against the four IELTS criteria.
          </>
        ),
      },
      {
        q: "Why use this instead of asking ChatGPT?",
        home: true,
        plain:
          `ChatGPT will give you a band, but you can't tell how close it is. We tested ours on ${CALIBRATION.essays} essays that already had real IELTS bands: ${CALIBRATION.exact} got exactly the same band, and ${CALIBRATION.withinHalf} were within half a band. Without writing a prompt you also get: an exam-style screen with a timer, a word count and exam questions; a full report with the four IELTS criteria, a note on each sentence, grammar and spelling fixes and better words with Uzbek meanings; a real IELTS teacher to mark the same essay when you want one (Human Check, paid separately); a band 8 to 9 answer to the same question and your own essay with the fixes applied; a short quiz built from your report, and your own sentences to practise again in our Telegram app; and your progress from one essay to the next. One full report every ${FREE_EVERY_DAYS} days is free.`,
        a: (
          <>
            <p>
              ChatGPT will give you a band, but you can&apos;t tell how close it is. We tested ours on {CALIBRATION.essays} essays that
              already had real IELTS bands: <strong>{CALIBRATION.exact} got exactly the same band, and {CALIBRATION.withinHalf} were within half a band.</strong>
            </p>
            <p>Without writing a prompt, you also get:</p>
            <ul>
              <li>
                <strong>An exam-style screen</strong> with a timer, a word count and exam questions.
              </li>
              <li>
                <strong>A full report</strong>: the four IELTS criteria, a note on each sentence, grammar and spelling
                fixes and better words with Uzbek meanings.
              </li>
              <li>
                <strong>A real teacher</strong> when you want one: Human Check sends the same essay to an IELTS teacher
                (paid separately).
              </li>
              <li>
                <strong>Something to compare with</strong>: a band 8 to 9 answer to the same question, and your own essay
                with the fixes applied.
              </li>
              <li>
                <strong>Practice from your mistakes</strong>: a short quiz built from your report, and your own sentences
                again in our Telegram app.
              </li>
              <li>
                <strong>Your progress</strong>: see how your band moves from one essay to the next.
              </li>
            </ul>
            <p>
              One full report every {FREE_EVERY_DAYS} days is free.{" "}
              <Link to="/sample-report">See a sample report</Link>.
            </p>
          </>
        ),
      },
      {
        q: "Is this the official IELTS test?",
        plain:
          "No. WriteReady is not connected to the British Council, IDP or Cambridge, and the band score you see is an estimate produced by AI, not an official result. Use it to practise and to find your weak points, not to predict your exam score.",
        a: (
          <>
            No. WriteReady is not connected to the British Council, IDP or Cambridge, and the band score you see is an
            estimate produced by AI, not an official result. Use it to practise and to find your weak points, not to
            predict your exam score. The full wording is in the <Link to="/terms#not-ielts">Terms of Service</Link>.
          </>
        ),
      },
      {
        q: "Do I need to pay to try it?",
        home: true,
        plain: `No. Every account gets 1 free AI feedback report every ${FREE_EVERY_DAYS} days, with no card needed. It is the same full report a paid plan gives: the band scores, a note on every sentence, vocabulary, grammar points and a sample answer. One report covers one essay, so write your free one in Quick Write or Relax. Mock Exam and Practice mark both tasks and come with a paid plan. The next free report is ready ${FREE_EVERY_DAYS} days after you use one. Paid plans give more reports a month, and AI checks on your own practice sentences.`,
        a: (
          <>
            No. Every account gets <strong>1 free AI feedback report every {FREE_EVERY_DAYS} days</strong>, with no card
            needed. It is the <strong>same full report</strong> a paid plan gives: the band scores, a note on every
            sentence, vocabulary, grammar points and a sample answer. One report covers <strong>one essay</strong>, so
            write your free one in Quick Write or Relax. AI feedback on a Mock Exam needs a paid plan or a report
            pack, and Practice comes with a paid plan. The next free report is ready{" "}
            {FREE_EVERY_DAYS} days after you use one. Paid plans give more reports a month, and AI checks on your own
            practice sentences.
          </>
        ),
      },
      {
        q: "What are the four practice modes?",
        home: true,
        plain:
          "Quick Write gives you one task, with a timer if you want it: start here, your free report works in it. Relax lets you paste your own question and chart, with no clock. Mock Exam runs a 60-minute timer over both tasks, like the real test; its AI feedback uses 2 reports. Practice gives you both tasks with a plan first and no clock. A Mock Exam is free to write, but AI feedback on it needs a paid plan or a report pack. Practice comes with a paid plan.",
        a: (
          <ul>
            <li>
              <strong>Quick Write</strong>: one task, with a timer if you want it. Start here: your free report works in it.
            </li>
            <li>
              <strong>Relax</strong>: paste your own question and chart, with no clock. Free report works here too.
            </li>
            <li>
              <strong>Mock Exam</strong>: a 60-minute timer over both tasks, like the real test. Free to write; AI feedback uses 2 reports from a paid plan or a report pack.
            </li>
            <li>
              <strong>Practice</strong>: both tasks with a plan first and no clock. Paid plans.
            </li>
          </ul>
        ),
      },
    ],
  },
  {
    title: "Plans and payment",
    items: [
      {
        q: "What do the paid plans include?",
        home: true,
        plain: `Basic is ${uzs(PLAN_INFO.basic.monthlyPriceUZS)} a month for ${PLAN_INFO.basic.monthlyAnalyses} AI reports. Standard is ${uzs(PLAN_INFO.standard.monthlyPriceUZS)} for ${PLAN_INFO.standard.monthlyAnalyses}. Premium is ${uzs(PLAN_INFO.premium.monthlyPriceUZS)} for ${PLAN_INFO.premium.monthlyAnalyses}. Every paid plan gives the same full report as the free one, plus AI checks on your practice sentences; the plans differ in how many reports a month you get.`,
        a: (
          <>
            <ul>
              <li>
                <strong>Basic</strong>: {uzs(PLAN_INFO.basic.monthlyPriceUZS)} a month, {PLAN_INFO.basic.monthlyAnalyses} AI reports.
              </li>
              <li>
                <strong>Standard</strong>: {uzs(PLAN_INFO.standard.monthlyPriceUZS)} a month, {PLAN_INFO.standard.monthlyAnalyses} AI reports.
              </li>
              <li>
                <strong>Premium</strong>: {uzs(PLAN_INFO.premium.monthlyPriceUZS)} a month, {PLAN_INFO.premium.monthlyAnalyses} AI reports.
              </li>
            </ul>
            Every paid plan gives the same full report as the free one, plus AI checks on your practice sentences. The
            plans differ in how many reports a month you get. See{" "}
            <Link to="/pricing">Pricing</Link>.
          </>
        ),
      },
      {
        q: "How do I pay?",
        plain:
          "Transfer the amount to the card shown at checkout, then send a screenshot of the receipt on Telegram. Your plan is switched on by hand, normally within 24 hours. Nothing renews automatically, so you are never charged without deciding to pay again.",
        a: (
          <>
            Transfer the amount to the card shown at checkout, then send a screenshot of the receipt on Telegram. Your
            plan is switched on by hand, normally <strong>within 24 hours</strong>. Nothing renews automatically, so you
            are never charged without deciding to pay again.
          </>
        ),
      },
      {
        q: "Can I get my money back?",
        plain:
          "No. Payments are final: we do not refund reports you did not use or a month you were too busy to write in. The two exceptions are if we take your money and never switch the plan on, or if we close the site while your plan is still running. That is why the free report exists, so you can try it before you pay.",
        a: (
          <>
            No. Payments are final: we do not refund reports you did not use, or a month you were too busy to write in.
            The two exceptions are if we take your money and never switch the plan on, or if we close the site while your
            plan is still running. That is why the free report exists, so you can try it before you pay. Full wording
            in the{" "}
            <Link to="/terms#refunds">Terms of Service</Link>.
          </>
        ),
      },
      {
        q: "Do unused reports carry over to next month?",
        plain: "No. Each month starts again at your plan's number, and anything you did not use is gone.",
        a: <>No. Each month starts again at your plan&apos;s number, and anything you did not use is gone.</>,
      },
      {
        q: "If a report fails, do I lose it?",
        plain:
          "No. If the AI report fails or comes back cut off, the site puts that report back on your account by itself. Send the same essay again and it is not counted twice.",
        a: (
          <>
            No. If the AI report fails or comes back cut off, the site puts that report back on your account by itself.
            Send the same essay again and it is not counted twice.
          </>
        ),
      },
    ],
  },
  {
    title: "Feedback and marking",
    items: [
      {
        q: "Is it as accurate as a real IELTS examiner?",
        home: true,
        plain:
          "No. It is an AI, and its band is an estimate. It marks with the official IELTS Writing band descriptors, uses the best-fit method examiners are trained to use, and points to evidence in your essay for every band it gives. So you can see which sentence cost you a mark. Your real exam result can still differ, so treat the band as a second opinion.",
        a: (
          <>
            <p>
              No. It is an AI, and its band is an estimate. It marks with the{" "}
              <strong>official IELTS Writing band descriptors</strong>, uses the best-fit method examiners are trained
              to use, and points to evidence in your essay for every band it gives.
            </p>
            <p>
              So you can see which sentence cost you a mark. Your real exam result can still differ, so treat the band as
              a second opinion. If you want a person to read your essay, use Human Check.
            </p>
          </>
        ),
      },
      {
        q: "How accurate is the band score?",
        plain:
          "It is an estimate. The AI marks against the four public IELTS criteria and explains why it gave each score, which makes it useful for spotting weak points. It is not an examiner, and real examiners sometimes disagree with each other too. Treat a half band either way as normal.",
        a: (
          <>
            It is an estimate. The AI marks against the four public IELTS criteria (task achievement, coherence and
            cohesion, lexical resource, grammatical range and accuracy) and explains why it gave each score, which is
            what makes it useful. It is not an examiner. Treat half a band either way as normal.
          </>
        ),
      },
      {
        q: "Can a real teacher check my essay?",
        home: true,
        plain:
          "Yes. Human Check sends one essay to a teacher on the site, paid from your account balance. You see the price before you confirm, and you choose which teacher. The teacher sends back a marked document.",
        a: (
          <>
            Yes. <strong>Human Check</strong> sends one essay to a teacher on the site, paid from your account balance.
            You see the price before you confirm, and you pick the teacher yourself. They send back a marked document.
          </>
        ),
      },
      {
        q: "How long does my essay need to be?",
        plain:
          "The same as the real exam: at least 150 words for Task 1 and at least 250 for Task 2. The page counts as you type and tells you when you have enough.",
        a: (
          <>
            The same as the real exam: <strong>150 words</strong> for Task 1 and <strong>250 words</strong> for Task 2.
            The page counts as you type and tells you when you have enough.
          </>
        ),
      },
      {
        q: "Can I keep a copy of my feedback?",
        plain:
          "Yes. You can download any report as a PDF while it is open. Your scores stay in your account. Later, you can download your last 10 reports from the dashboard on Premium, or your last 3 on the other paid plans. A new report replaces the oldest one.",
        a: (
          <>
            Yes. You can download any report as a PDF while it is open. Your scores stay in your account. Later, you can
            download your last <strong>10</strong> reports from the dashboard on Premium, or your last{" "}
            <strong>3</strong> on the other paid plans. A new report replaces the oldest one.
          </>
        ),
      },
      {
        q: "Is the feedback in Uzbek or English?",
        plain:
          "Both. The explanations are in English, and new vocabulary comes with its Uzbek meaning. Your essay itself must be in English, because that is what the exam marks.",
        a: (
          <>
            Both. The explanations are in English, and new vocabulary comes with its Uzbek meaning. Your essay itself has
            to be in English, because that is what the exam marks.
          </>
        ),
      },
    ],
  },
  {
    title: "Accounts and privacy",
    items: [
      {
        q: "Is my writing used to train AI?",
        home: true,
        plain:
          "No. Your essay is sent to an AI provider to produce your feedback and nothing else, and under the terms we have with that provider it is not used to train its models.",
        a: (
          <>
            No. Your essay goes to an AI provider to produce your feedback and nothing else, and under the terms we have
            with that provider it is not used to train its models. The detail is in the{" "}
            <Link to="/privacy#essays">Privacy Policy</Link>.
          </>
        ),
      },
      {
        q: "Can I delete my account?",
        plain:
          "Yes. Ask us on Telegram and we remove your profile, your feedback reports, your submissions and your notifications.",
        a: (
          <>
            Yes. Ask us on Telegram and we remove your profile, your feedback reports, your submissions and your
            notifications. See <Link to="/privacy#how-long">how long we keep data</Link>.
          </>
        ),
      },
      {
        q: "Does it work on a phone?",
        plain:
          "Yes, in a mobile browser. The writing screen stacks the question above your answer instead of side by side. For a full mock exam a laptop is closer to the real computer-based test.",
        a: (
          <>
            Yes, in a mobile browser. The writing screen stacks the question above your answer instead of side by side.
            For a full mock exam a laptop is closer to the real computer-based test.
          </>
        ),
      },
      {
        q: "Something is broken, or I have a question you have not answered.",
        plain: `Message us on Telegram at @${LEGAL.telegram}. There is also a feedback button inside the site for reporting a problem.`,
        a: (
          <>
            Message us on Telegram at{" "}
            <a href={TELEGRAM_CONTACT_URL} target="_blank" rel="noopener noreferrer">
              @{LEGAL.telegram}
            </a>
            . There is also a feedback button inside the site for reporting a problem.
          </>
        ),
      },
    ],
  },
];

/** The FAQPage structured data the build puts into /faq's HTML (scripts/lib/publicPageContent.tsx). */
export function faqJsonLd(): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: GROUPS.flatMap((g) =>
      g.items.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.plain },
      })),
    ),
  });
}

/** The handful a first-time visitor actually asks, for the home page. */
export const HOME_QUESTIONS: Qa[] = GROUPS.flatMap((g) => g.items).filter((item) => item.home);
