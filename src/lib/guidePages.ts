import { PLAN_INFO } from '@/lib/plans';
import { FREE_EVERY_DAYS } from '@/lib/freeAllowance';
import { CALIBRATION } from '@/lib/calibration';
import { publicPageFor } from '@/lib/pageSeo';

/**
 * The guide pages: one page for each question people ask a search engine or
 * an AI assistant about checking IELTS Writing ("Can AI check my Task 2
 * essay?", "Where can I check IELTS Writing in Uzbekistan?"). Plain data, so
 * the page (src/pages/GuidePage.tsx) and the HTML the build writes for readers
 * that run no scripts (scripts/lib/publicPageContent.tsx) say the same words.
 *
 * Every claim here has to be true of the product: prices come from PLAN_INFO,
 * the accuracy figure from CALIBRATION (the same one the FAQ gives). Do not add
 * a number that is not in the code or the FAQ.
 */

export interface GuideSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  /** The section is written in Uzbek. */
  uz?: boolean;
}

export interface GuideQa {
  q: string;
  a: string;
}

export interface GuidePage {
  path: string;
  /** The search title; the site name follows it. */
  title: string;
  description: string;
  /** The heading on the page. */
  h1: string;
  lead: string;
  sections: GuideSection[];
  faqs: GuideQa[];
  cta: { label: string; to: string };
}

/** A guide's address, title and description, kept in src/lib/pageSeo.ts with every other public page's. */
function seo(path: string): { path: string; title: string; description: string } {
  const page = publicPageFor(path);
  if (!page) throw new Error(`${path} is not in PUBLIC_PAGES`);
  return { path, title: page.title, description: page.description };
}

const uzs = (n: number) => `${n.toLocaleString('en-US')} UZS`;
const { basic, standard, premium } = PLAN_INFO;
const PRICES = `Basic ${uzs(basic.monthlyPriceUZS)} a month for ${basic.monthlyAnalyses} reports, Standard ${uzs(standard.monthlyPriceUZS)} for ${standard.monthlyAnalyses}, Premium ${uzs(premium.monthlyPriceUZS)} for ${premium.monthlyAnalyses}`;
const FREE = `One full report every ${FREE_EVERY_DAYS} days is free, with no card needed.`;
const ACCURACY = `We tested the marking on ${CALIBRATION.essays} essays that already had real IELTS bands: ${CALIBRATION.exact} got exactly the same band, and ${CALIBRATION.withinHalf} were within half a band.`;
const NOT_OFFICIAL = 'WriteReady bands are AI estimates, not official IELTS results. WriteReady is not connected to the British Council, IDP or Cambridge.';

const REPORT_PARTS = [
  'An estimated band for each of the four criteria and an overall band, rounded the IELTS way.',
  'A note on every sentence: what works, what is wrong, and a better version.',
  'Grammar points taken from your own mistakes, each with the corrected sentence.',
  'Better words and collocations for the topic, each with its Uzbek meaning.',
  'The three things to fix first to reach the next band.',
  'A band 8 to 9 answer to the same question, and your own essay with the fixes applied.',
];

export const GUIDE_PAGES: GuidePage[] = [
  {
    ...seo('/ielts-writing-task-1-checker'),
    h1: 'IELTS Writing Task 1 checker',
    lead: 'Write your Task 1 answer, add the chart if it is your own question, and get an estimated band for each of the four criteria with a note on every sentence. Academic reports and General Training letters are both marked.',
    sections: [
      {
        heading: 'What the checker looks at in Task 1',
        paragraphs: ['Task 1 is marked on Task Achievement, Coherence and Cohesion, Lexical Resource, and Grammatical Range and Accuracy. Before it gives a band, the checker runs the same checks an examiner does for this task:'],
        bullets: [
          'Overview: is there a clear summary of the main trends, differences or stages? A clear overview is part of Band 7 and above; a vague one fits Band 6, and none at all fits Band 5.',
          'Key features: are the main features picked out and supported with figures? Going through every number in order, with no grouping or comparison, is mechanical and holds the band at 5.',
          'Nothing beyond the visual: reasons, opinions or predictions the chart does not show count as irrelevant content.',
          'General Training letters: are all three bullet points covered and extended, is the purpose clear, and does the tone suit the reader all the way through?',
          'Length: at least 150 words. The page counts as you type.',
        ],
      },
      {
        heading: 'Charts, tables, maps and processes',
        paragraphs: [
          'Practice and Mock exam give you Task 1 questions with their charts: graphs, tables, maps and processes. In Relax you can paste any Task 1 question and upload a photo or screenshot of its chart, so a question from your teacher or a Cambridge book is marked against the chart itself.',
          'Recommended time in the exam is 20 minutes. Task 2 is worth twice as much, so do not spend longer on Task 1.',
        ],
      },
      { heading: 'What the report gives you', bullets: REPORT_PARTS },
      { heading: 'Price', paragraphs: [`${FREE} Paid plans are paid one month at a time and never renew on their own: ${PRICES}.`] },
    ],
    faqs: [
      { q: 'Can AI check IELTS Writing Task 1?', a: `Yes. WriteReady reads the chart and your answer and marks it on the four official criteria, with the overview and key features checked first. ${ACCURACY} The band is still an estimate.` },
      { q: 'Does it check General Training letters?', a: 'Yes. Paste the letter task in Relax. The checker looks for all three bullet points, a clear purpose and a tone that suits the reader.' },
      { q: 'Can I check a Task 1 question from my book?', a: 'Yes. In Relax, paste the question and upload a photo or screenshot of the chart.' },
    ],
    cta: { label: 'Check a Task 1 answer', to: '/writing/quick' },
  },
  {
    ...seo('/ielts-writing-task-2-checker'),
    h1: 'IELTS Writing Task 2 essay checker',
    lead: 'Write or paste your Task 2 essay and get an estimated band for each criterion, a note on every sentence, and a band 8 to 9 answer to the same question.',
    sections: [
      {
        heading: 'Every part of the question, checked first',
        paragraphs: ['Most Task 2 essays lose marks on Task Response because one part of the question gets a thin answer, or none. Before scoring, the checker works out what the question asks for and checks each part:'],
        bullets: [
          'Opinion ("To what extent do you agree or disagree?"): a clear position, kept the same from the introduction to the conclusion.',
          'Discussion ("Discuss both views and give your opinion"): both views, and your own opinion as well.',
          'Two-part questions ("Why is this happening? Is it positive or negative?"): an answer to each part.',
          'Advantages and disadvantages: both sides, and which outweighs the other when the question asks.',
          'All parts answered and developed is needed for Band 7 and above; a part answered much more thinly fits Band 6; a part left out fits Band 5.',
        ],
      },
      {
        heading: 'Coherence, vocabulary and grammar',
        paragraphs: [
          'Each paragraph is checked for one clear main idea and for supporting points that link back to it. Vocabulary is checked for precise topic words, collocations and repetition; grammar for the range of sentence types and how many sentences are free of errors. Every band comes with the sentences that earned it, so you can see which sentence cost you a mark.',
          'Task 2 needs at least 250 words and is worth twice as much as Task 1. Recommended time in the exam is 40 minutes.',
        ],
      },
      { heading: 'What the report gives you', bullets: REPORT_PARTS },
      { heading: 'Price', paragraphs: [`${FREE} Paid plans are paid one month at a time and never renew on their own: ${PRICES}.`] },
    ],
    faqs: [
      { q: 'Can AI check my IELTS Task 2 essay?', a: `Yes. WriteReady marks it on Task Response, Coherence and Cohesion, Lexical Resource, and Grammatical Range and Accuracy, using the public IELTS band descriptors. ${ACCURACY}` },
      { q: 'Is it better than asking ChatGPT for a band?', a: 'ChatGPT gives a band, but you cannot tell how close it is. WriteReady was tested against real IELTS bands, uses an exam-style screen with a timer and word count, and gives a full report without you writing a prompt.' },
      { q: 'Can a teacher check the same essay?', a: 'Yes. Human Check sends one essay to a teacher on the site, paid from your balance. You see the price and choose the teacher before you confirm.' },
    ],
    cta: { label: 'Check a Task 2 essay', to: '/writing/quick' },
  },
  {
    ...seo('/ielts-writing-uzbekistan'),
    h1: 'IELTS Writing practice for students in Uzbekistan',
    lead: 'WriteReady is an IELTS Writing checker made in Uzbekistan for Uzbek students. You write on a screen like the computer-based exam, and the feedback explains your mistakes with Uzbek meanings for new words.',
    sections: [
      {
        heading: 'Why it is made for Uzbek students',
        bullets: [
          'New vocabulary comes with its Uzbek meaning, and the explanations are in plain English.',
          'The writing screen copies the computer-delivered IELTS, the format test centres in Uzbekistan use.',
          `Prices are in UZS and paid one month at a time: ${PRICES}. ${FREE}`,
          'A Telegram bot checks an essay in the chat and sends a short daily practice.',
          'Learning centres can enrol their students with an invite link and see their scores.',
          'Support answers on Telegram.',
        ],
      },
      {
        heading: 'What you can do on WriteReady',
        bullets: [
          'Mock exam: Task 1 and Task 2 in 60 minutes, timed like test day.',
          'Practice: both tasks with no timer.',
          'Quick write: one Task 1 or Task 2 question.',
          'Relax: paste any question, with its chart, and write with no countdown.',
          'Band 7+ sample answers with Uzbek vocabulary, a free band calculator and a free English level test.',
        ],
      },
      {
        heading: 'O‘zbek tilida qisqacha',
        uz: true,
        paragraphs: [
          'WriteReady — O‘zbekistonda IELTS Writing’ni tekshirish uchun yaratilgan sayt. Task 1 yoki Task 2 javobingizni haqiqiy kompyuter imtihoniga o‘xshash ekranda yozasiz va to‘rtta rasmiy mezon bo‘yicha taxminiy band olasiz.',
          'Har bir gapga izoh, grammatika xatolari, yangi so‘zlarning o‘zbekcha ma’nosi va shu savolga band 8–9 javob beriladi. Har 30 kunda bitta to‘liq hisobot bepul, pullik tariflar oyiga 19 000 so‘mdan boshlanadi.',
          'Band — sun’iy intellekt bergan taxminiy baho, rasmiy IELTS natijasi emas.',
        ],
      },
    ],
    faqs: [
      { q: 'What is the best IELTS Writing checker in Uzbekistan?', a: 'Pick one that marks on the four official criteria, shows the evidence for each band, and explains mistakes in a way you understand. WriteReady does all three, with Uzbek meanings for vocabulary and prices in UZS. Try the free report and judge for yourself.' },
      { q: 'O‘zbekistonda IELTS insho qayerda tekshiriladi?', a: 'WriteReady’da: inshoni yozasiz yoki joylaysiz, bir necha daqiqada to‘rt mezon bo‘yicha band va har bir gapga izoh olasiz. Har 30 kunda bitta hisobot bepul.' },
      { q: 'Is it the official IELTS?', a: NOT_OFFICIAL },
    ],
    cta: { label: 'Start a free mock exam', to: '/writing/mock' },
  },
  {
    ...seo('/how-scoring-works'),
    h1: 'How WriteReady scores IELTS Writing',
    lead: 'What happens to your essay after you press Submit, how the band is worked out, how far you can trust it, and who is behind WriteReady.',
    sections: [
      {
        heading: 'The marking',
        bullets: [
          'The AI marks against the public IELTS Writing band descriptors, the same document examiners use, for Task 1 and Task 2 separately.',
          'It reads the task first: for Task 1, the main features of the chart; for Task 2, every part the question asks for.',
          'It collects evidence from your essay for each criterion: the overview or position, how paragraphs link, precise words and word errors, sentence types and error-free sentences.',
          'It gives each criterion the band whose description fits best, the best-fit method examiners are trained in, and quotes the sentences behind it.',
          'The overall band is the average of the four, rounded the IELTS way: .25 rounds up to .5 and .75 rounds up to the next band.',
        ],
      },
      {
        heading: 'How accurate it is',
        paragraphs: [
          ACCURACY,
          'Treat half a band either way as normal: trained examiners sometimes differ by that much too. The band is useful for finding the criterion that holds you back, not for predicting your exact exam score. When you want a person to read your essay, Human Check sends it to a teacher.',
        ],
      },
      {
        heading: 'Your essay and your data',
        paragraphs: ['Your essay is sent to an AI provider only to produce your feedback, and under our terms with that provider it is not used to train its models. You can ask us on Telegram to delete your account, and with it your essays and reports.'],
      },
      {
        heading: 'Who makes WriteReady',
        paragraphs: [
          'WriteReady is an independent project built and run in Uzbekistan. It is used by individual students and by learning centres, which enrol their students and follow their scores.',
          NOT_OFFICIAL,
        ],
      },
    ],
    faqs: [
      { q: 'Which criteria does WriteReady score?', a: 'Task Achievement (Task Response in Task 2), Coherence and Cohesion, Lexical Resource, and Grammatical Range and Accuracy, each on the IELTS band scale.' },
      { q: 'How accurate is the WriteReady band?', a: `${ACCURACY} It is an estimate; treat half a band either way as normal.` },
      { q: 'Is my essay used to train AI?', a: 'No. It is used only to produce your feedback.' },
    ],
    cta: { label: 'See a sample report', to: '/sample-report' },
  },
];

export function guidePageFor(path: string): GuidePage | undefined {
  return GUIDE_PAGES.find((p) => p.path === path);
}
