import { useState } from 'react';
import { Link } from 'react-router';
import levelArt from '@/assets/people/level.svg';
import wordsArt from '@/assets/people/words.svg';
import writeArt from '@/assets/people/write.svg';
import compareArt from '@/assets/people/compare.svg';
import phoneArt from '@/assets/people/phone.svg';
import teacherArt from '@/assets/people/teacher.svg';
import { TELEGRAM_BOT_URL } from '@/lib/links';
import { SAMPLE_FEEDBACK } from '@/components/report/sampleReport';
import { SentenceFix } from './SentenceFix';
import { BTN, FOCUS, H2, H2_SMALL, H3, LIFT, SECTION, external } from './ui';

/*
 * The home page's middle: the four steps, the four ways to write, vocabulary,
 * sample answers, the Telegram question of the day and the two kinds of
 * feedback. The examples in them are written for this page, except the report
 * preview, which comes from the made-up essay on /sample-report.
 */

const STEPS = [
  { art: levelArt, field: 'bg-field-amber', title: 'Find your level', text: 'Free test, 40 questions, about 20 minutes, no sign-up.', link: { to: '/level-test', label: 'Take the level test' } },
  { art: wordsArt, field: 'bg-field-mint', title: 'Learn the words', text: 'Pick a topic and learn the words for it.' },
  { art: writeArt, field: 'bg-[#4f46e5]', title: 'Write a recent question', text: 'On the exam screen, with the clock on.' },
  { art: compareArt, field: 'bg-field-lilac', title: 'Compare your answer', text: 'With a Band 7+ sample answer, or ask for feedback.' },
];

export function Steps() {
  return (
    <section id="how" aria-labelledby="how-title" className={SECTION}>
      <h2 id="how-title" className={`${H2_SMALL} mb-8`}>Learn. Write. Improve.</h2>
      <ol className="m-0 grid list-none gap-x-6 gap-y-7 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, i) => (
          <li key={step.title} data-reveal className="group max-sm:grid max-sm:grid-cols-[124px_minmax(0,1fr)] max-sm:items-start max-sm:gap-4">
            <div className={`flex h-[150px] items-end justify-center overflow-hidden rounded-[18px] sm:h-[230px] sm:rounded-3xl ${step.field}`}>
              <img src={step.art} alt="" loading="lazy" decoding="async" className="block h-[130px] w-auto max-w-[96%] origin-bottom transition-transform duration-300 group-hover:scale-[1.07] motion-reduce:transition-none sm:h-[204px]" />
            </div>
            <div>
              <p className="m-0 font-mono font-semibold text-ds-primary-text sm:mt-[18px]">{i + 1}</p>
              <h3 className="m-0 mb-1.5 mt-1 font-display text-[22px] font-extrabold tracking-[-0.02em] text-ds-ink">{step.title}</h3>
              <p className="m-0 text-ds-muted">{step.text}</p>
              {step.link && (
                <Link to={step.link.to} className={`mt-2 inline-flex min-h-11 items-center font-semibold text-ds-primary-text ${FOCUS}`}>
                  {step.link.label}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A bar of the hour: its share of 60 minutes and its colour. */
type Bar = { flex: number; label?: string; look?: string };
const DASHED = 'border-2 border-dashed border-[#8f8ad6]';

const WAYS: { name: string; text: string; href: string; cost: string; bars: Bar[] }[] = [
  {
    name: 'Mock exam', text: 'Both tasks, in the order you choose.', href: '/writing/mock', cost: 'Free to write',
    bars: [{ flex: 40, label: 'Task 2, 40 min', look: 'bg-[#4f46e5] text-white' }, { flex: 20, label: 'Task 1, 20 min', look: 'bg-field-amber text-field-ink' }],
  },
  {
    name: 'Quick write', text: 'One task.', href: '/writing/quick', cost: 'Free to write',
    bars: [{ flex: 20, label: '20 min', look: 'bg-field-lilac text-field-ink' }, { flex: 20, label: 'or 40 min', look: `${DASHED} text-ds-ink` }, { flex: 20 }],
  },
  {
    name: 'Relax', text: 'Your own question.', href: '/writing/relax', cost: 'Free to write',
    bars: [{ flex: 1, label: 'No clock. Take your time.', look: `${DASHED} text-ds-ink` }],
  },
  {
    name: 'Practice', text: 'Plan first, then write.', href: '/writing/practice', cost: 'Paid plans',
    bars: [{ flex: 18, label: 'Plan', look: 'bg-field-mint text-field-ink' }, { flex: 42, label: 'Write, no clock', look: `${DASHED} text-ds-ink` }],
  },
];

export function Ways() {
  return (
    <section id="practice" aria-labelledby="practice-title" className={SECTION}>
      <h2 id="practice-title" className={`${H2_SMALL} mb-6`}>How much time do you have?</h2>
      <ul className="m-0 list-none border-t-2 border-ds-ink p-0">
        {WAYS.map((way) => (
          <li key={way.name} data-reveal>
            <Link
              to={way.href}
              className={`group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 border-b border-ds-border py-[18px] text-ds-ink no-underline hover:text-ds-ink hover:no-underline md:grid-cols-[260px_minmax(0,1fr)_130px] ${FOCUS}`}
            >
              <span className="min-w-0">
                <span className="block font-display text-[27px] font-extrabold tracking-[-0.025em] group-hover:text-ds-primary-text">{way.name}</span>
                <span className="block text-base text-ds-muted">{way.text}</span>
              </span>
              <span className="col-span-2 row-start-2 flex h-11 min-w-0 gap-1 md:col-span-1 md:row-start-auto md:h-[52px]">
                {way.bars.map((bar, i) => (
                  <span key={i} style={{ flex: `${bar.flex} 1 0` }} className={`box-border flex min-w-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-[10px] px-2 text-[13px] font-semibold sm:text-[15px] ${bar.look ?? ''}`}>
                    {bar.label}
                  </span>
                ))}
              </span>
              <span className="text-right text-[15px] font-semibold">{way.cost}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const WORDS = [
  ['Environment', 'carbon emissions', 'uglerod chiqindilari', 'Many cities want to cut carbon emissions from cars and buses.'],
  ['Education', 'tuition fees', 'o‘qish uchun to‘lov', 'High tuition fees stop some students from going to university.'],
  ['Work', 'job satisfaction', 'ishdan qoniqish', 'For many people, job satisfaction matters more than a high salary.'],
  ['Health', 'a balanced diet', 'muvozanatli ovqatlanish', 'Schools can teach children why a balanced diet is important.'],
  ['Technology', 'rely on', 'ishonib qolmoq, tayanmoq', 'People rely on their phones to find almost any information.'],
  ['Society', 'an ageing population', 'aholining qarib borishi', 'An ageing population needs more doctors and nurses.'],
] as const;

export function Vocabulary() {
  const [topic, setTopic] = useState(0);
  const [name, word, uz, example] = WORDS[topic];
  return (
    <section id="vocabulary" aria-labelledby="vocabulary-title" className={SECTION}>
      <div className="grid items-center gap-x-16 gap-y-9 rounded-[32px] bg-field-lilac px-[clamp(20px,4.6vw,64px)] py-[clamp(28px,4.6vw,64px)] text-field-ink lg:grid-cols-2">
        <div>
          <h2 id="vocabulary-title" className={`${H2} mb-4 text-field-ink`}>
            Words for the topics that <em className="font-accent whitespace-nowrap">come up.</em>
          </h2>
          <p className="m-0 mb-6 max-w-[440px] text-lg">
            Pick a topic. Learn its words with Uzbek meanings, see them in an article, do the exercises, then use them in an exam question.
          </p>
          <div role="group" aria-label="Topic" className="flex flex-wrap gap-2">
            {WORDS.map((w, i) => (
              <button key={w[0]} type="button" aria-pressed={topic === i} onClick={() => setTopic(i)} className={`min-h-12 cursor-pointer rounded-xl border-0 px-[18px] font-[inherit] text-base font-semibold ${topic === i ? 'bg-ds-inverse text-ds-inverse-text' : 'bg-ds-surface text-ds-ink'} ${FOCUS}`}>
                {w[0]}
              </button>
            ))}
          </div>
        </div>
        <div data-reveal className="flex min-w-0 flex-col gap-3">
          <div className="relative mx-1.5 mb-1 mt-2">
            <span aria-hidden="true" className="absolute inset-0 rotate-3 rounded-[22px] bg-[var(--lime)]" />
            <span aria-hidden="true" className="absolute inset-0 -rotate-[2.5deg] rounded-[22px] bg-[#4f46e5]" />
            <div aria-live="polite" className="relative rounded-[22px] bg-ds-surface p-[clamp(22px,2.6vw,32px)] text-ds-ink">
              <p className="m-0 text-[15px] text-ds-muted">{name}</p>
              <p className="m-0 mb-1 mt-1.5 font-display text-[clamp(30px,3.2vw,42px)] font-extrabold leading-[1.1] tracking-[-0.03em]">{word}</p>
              <p lang="uz" className="m-0 text-[19px] font-semibold text-ds-primary-text">{uz}</p>
              <p className="m-0 mt-[18px] min-h-[54px] border-t border-ds-border pt-[18px]">{example}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] bg-[#14132b] px-6 py-[18px] text-white">
            <span>Words you miss come back for review.</span>
            <Link to="/vocabulary" className={`inline-flex min-h-11 items-center rounded-[10px] bg-white px-[18px] font-semibold text-[#14132b] no-underline hover:text-[#14132b] hover:no-underline ${LIFT}`}>
              Open Vocabulary
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

const TABS = ['Answer', 'Outline', 'Vocabulary', 'Grammar'];
const MARK = 'rounded-sm bg-field-amber text-field-ink';

export function Samples() {
  const [tab, setTab] = useState(0);
  return (
    <section id="samples" aria-labelledby="samples-title" className={SECTION}>
      <div className="grid items-start gap-x-16 gap-y-8 lg:grid-cols-2">
        <div>
          <h2 id="samples-title" className={`${H2} mb-4`}>See what Band 7+ looks like.</h2>
          <p className="m-0 mb-6 max-w-[420px] text-lg text-ds-muted">
            Answers to exam questions, each with an outline, vocabulary in Uzbek and grammar notes. No account needed.
          </p>
          <Link to="/questions" className={BTN}>Browse sample answers</Link>
        </div>
        <div data-reveal className="min-w-0 overflow-hidden rounded-[22px] border border-ds-border bg-ds-surface">
          <div role="group" aria-label="Sample parts" className="flex overflow-x-auto border-b border-ds-border px-1 sm:px-3">
            {TABS.map((label, i) => (
              <button key={label} type="button" aria-pressed={tab === i} onClick={() => setTab(i)} className={`min-h-[54px] flex-none cursor-pointer border-0 border-b-[3px] border-solid bg-transparent px-2.5 font-[inherit] text-[15px] font-semibold sm:px-3.5 sm:text-base ${tab === i ? 'border-b-[#4f46e5] text-ds-primary-text' : 'border-b-transparent text-ds-muted'} ${FOCUS}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="box-border min-h-[290px] p-[clamp(20px,2.4vw,30px)] text-[17px] leading-[1.65] text-ds-ink">
            {tab === 0 && (
              <>
                <p className="m-0 mb-3.5 text-[15px] text-ds-muted">Should schools teach practical skills, such as cooking and managing money?</p>
                <p className="m-0">
                  Schools have long been judged by exam results, yet many young adults leave them unable to plan a budget.{' '}
                  <span className={MARK}>While parents are well placed to teach such skills</span>, not every family has the time or the
                  knowledge. I therefore believe that schools should <span className={MARK}>share this responsibility</span>, above all when it
                  comes to money.
                </p>
              </>
            )}
            {tab === 1 && (
              <ol className="m-0 pl-[22px]">
                <li><strong>Introduction:</strong> both views, then a clear opinion</li>
                <li><strong>Home:</strong> parents can teach in real situations</li>
                <li><strong>School:</strong> every student gets the same chance</li>
                <li><strong>Conclusion:</strong> schools share the job, starting with money</li>
              </ol>
            )}
            {tab === 2 && (
              <dl className="m-0 grid gap-4 sm:grid-cols-2">
                {[['plan a budget', 'byudjet tuzmoq'], ['share responsibility', 'mas’uliyatni bo‘lishmoq'], ['be well placed to', 'qulay imkoniyatga ega bo‘lmoq'], ['practical skills', 'amaliy ko‘nikmalar']].map(([en, uz]) => (
                  <div key={en}>
                    <dt className="font-semibold">{en}</dt>
                    <dd lang="uz" className="m-0 text-ds-primary-text">{uz}</dd>
                  </div>
                ))}
              </dl>
            )}
            {tab === 3 && (
              <>
                <p className="m-0 mb-3 font-bold">While + clause, main clause</p>
                <p className="m-0 mb-3">“While parents are well placed to teach such skills, not every family has the time.”</p>
                <p className="m-0 text-ds-muted">Puts two opposite ideas in one sentence. Use a comma between them.</p>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

const ANSWERS = ['have should be has', 'number should be amount', 'since should be for'];

/** The Telegram bot's question of the day, to try here. Shown only while the bot is announced (Admin, Telegram bot). */
export function Daily() {
  const [answer, setAnswer] = useState<number | null>(null);
  return (
    <section aria-labelledby="daily-title" className={SECTION}>
      <div className="grid items-center gap-x-16 gap-y-8 overflow-hidden rounded-[32px] bg-[#4f46e5] px-[clamp(20px,4.6vw,64px)] pt-[clamp(32px,4vw,56px)] text-white lg:grid-cols-2">
        <div className="lg:pb-14">
          <h2 id="daily-title" className="m-0 mb-4 font-display text-[clamp(38px,5vw,70px)] font-extrabold leading-none tracking-[-0.04em] text-white">
            30 seconds <span className="whitespace-nowrap">a day.</span>
          </h2>
          <p className="m-0 mb-6 max-w-[460px] text-lg">
            One short question a day: a word, a mistake to spot, a paraphrase, a linking word or a Task 1 sentence. Questions you get wrong
            come back.
          </p>
          <a href={TELEGRAM_BOT_URL} {...external} className={`inline-flex min-h-[52px] items-center rounded-[14px] bg-white px-6 font-semibold text-[#14132b] no-underline hover:text-[#14132b] hover:no-underline ${LIFT}`}>
            Open in Telegram<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
        <div className="flex min-w-0 items-end justify-center">
          <img src={phoneArt} alt="" loading="lazy" decoding="async" className="relative z-[1] -mr-3 block h-[300px] w-auto max-sm:hidden" />
          <div data-reveal className="box-border min-w-0 flex-[0_1_330px] rounded-t-[40px] bg-[#14132b] px-2.5 pt-2.5">
            <div className="box-border min-h-[414px] rounded-t-[31px] bg-ds-surface px-5 pb-7 pt-[26px] text-ds-ink">
              <p className="m-0 text-[15px] text-ds-muted">Today’s question</p>
              <p className="m-0 mb-3.5 mt-0.5 font-display text-[25px] font-extrabold tracking-[-0.02em]">Spot the mistake</p>
              <p className="m-0 mb-4 rounded-[14px] bg-ds-chip p-4 text-lg leading-[1.45]">The number of cars have increased since 2010.</p>
              <div className="flex flex-col gap-2">
                {ANSWERS.map((label, i) => (
                  <button key={label} type="button" onClick={() => setAnswer(i)} className={`min-h-[50px] cursor-pointer rounded-[10px] border border-solid px-4 text-left font-[inherit] text-base font-semibold ${answer === i ? (i === 0 ? 'border-ds-ink bg-field-mint text-field-ink' : 'border-ds-ink bg-field-amber text-field-ink') : 'border-ds-border bg-ds-surface text-ds-ink'} ${FOCUS}`}>
                    {label}
                  </button>
                ))}
              </div>
              <p aria-live="polite" className="m-0 mt-3.5 min-h-[46px] text-base leading-[1.45]">
                {answer === null ? 'Tap an answer.' : answer === 0 ? 'Right. “The number” is one thing, so use has.' : 'Not this one. The question will come back later.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const TILE = `flex min-w-0 flex-col justify-between gap-5 rounded-[22px] border border-ds-border bg-ds-surface p-6 text-ds-ink no-underline hover:border-ds-primary hover:text-ds-ink hover:no-underline ${LIFT} ${FOCUS}`;
const TILE_TITLE = 'block font-display text-[23px] font-extrabold tracking-[-0.02em]';

const { scores } = SAMPLE_FEEDBACK;
const CRITERIA = [
  { name: 'Task Response', band: scores.taskAchievement, field: 'bg-ds-primary-soft text-ds-ink' },
  { name: 'Coherence and Cohesion', band: scores.coherenceCohesion, field: 'bg-field-amber text-field-ink' },
  { name: 'Lexical Resource', band: scores.lexicalResource, field: 'bg-field-mint text-field-ink' },
  { name: 'Grammatical Range and Accuracy', band: scores.grammaticalRangeAccuracy, field: 'bg-field-lilac text-field-ink' },
];

/** What an AI report looks like: the bands and three corrected sentences of the sample report. */
function ReportPreview() {
  return (
    <div className="grid items-center gap-x-10 gap-y-8 rounded-3xl border border-ds-border bg-ds-panel p-[clamp(20px,3.4vw,44px)] text-ds-ink lg:grid-cols-2">
      <div className="min-w-0">
        <h3 className={H3}>AI feedback</h3>
        <p className="m-0 mb-6 mt-2 text-ds-muted">An estimated band and sentence corrections in Uzbek and English. One free report every 30 days.</p>
        <div className="mb-2 flex items-center justify-between gap-4 rounded-2xl bg-[#4f46e5] px-5 py-4 text-white">
          <p className="m-0 font-semibold">
            Estimated band
            <span className="block text-sm font-normal">Sample Task 2 essay</span>
          </p>
          <p className="m-0 font-display text-[52px] font-extrabold leading-none tracking-[-0.03em] text-[var(--lime)]">{scores.overall.toFixed(1)}</p>
        </div>
        <dl className="m-0 grid grid-cols-2 gap-2">
          {CRITERIA.map(({ name, band, field }) => (
            <div key={name} className={`flex flex-col justify-between gap-2 rounded-2xl px-4 py-3.5 ${field}`}>
              <dt className="text-sm font-semibold leading-snug">{name}</dt>
              <dd className="m-0 font-display text-[26px] font-extrabold leading-none">{band.toFixed(1)}</dd>
            </div>
          ))}
        </dl>
        <Link to="/sample-report" className={`${BTN} mt-6 max-sm:w-full`}>Open a sample report</Link>
      </div>
      <SentenceFix />
    </div>
  );
}

export function SecondOpinion() {
  return (
    <section aria-labelledby="opinion-title" className={SECTION}>
      <h2 id="opinion-title" className="m-0 mb-6 font-display text-[clamp(30px,2.8vw,38px)] font-extrabold leading-[1.1] tracking-[-0.03em] text-ds-ink">
        Want a second opinion?
      </h2>
      <ReportPreview />
      <div className="mt-6 flex items-end gap-2 overflow-hidden rounded-3xl bg-field-amber text-field-ink">
        <div className="min-w-0 flex-1 self-center py-7 pl-[clamp(20px,3.4vw,44px)]">
          <h3 className={H3}>Human Check</h3>
          <p className="m-0 mt-2">A real IELTS teacher marks your essay. You see the price first.</p>
          <Link to="/writing/quick" className={`mt-3 inline-flex min-h-11 items-center font-bold text-field-ink underline hover:text-field-ink ${FOCUS}`}>Write an essay</Link>
        </div>
        <img src={teacherArt} alt="" loading="lazy" decoding="async" className="mr-3 mt-5 block h-auto w-[36%] max-w-[190px] self-end sm:mr-[clamp(20px,3.4vw,44px)]" />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Link to="/auth?mode=signup" className={TILE}>
          <span className="block min-h-[76px]">
            <span className="mb-2.5 block text-sm text-ds-muted">Your streak</span>
            <span aria-hidden="true" className="flex justify-between gap-[5px]">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <span key={i} className={`flex aspect-square max-w-[34px] flex-1 items-center justify-center rounded-full text-[13px] font-semibold ${i < 5 ? 'bg-[#4f46e5] text-white' : 'bg-ds-primary-soft text-ds-muted'}`}>{d}</span>
              ))}
            </span>
          </span>
          <span>
            <span className={TILE_TITLE}>Dashboard</span>
            <span className="mt-1 block text-base text-ds-muted">Your progress, your streak and the days left to your exam.</span>
          </span>
        </Link>
        <Link to="/band-calculator" className={TILE}>
          <span className="block min-h-[76px]">
            <span aria-hidden="true" className="flex h-14 gap-1.5 text-[15px] font-semibold text-field-ink">
              <span className="flex flex-1 items-center justify-center rounded-[10px] bg-field-amber">Task 1</span>
              <span className="flex flex-[2] items-center justify-center rounded-[10px] bg-field-lilac">Task 2</span>
            </span>
            <span className="mt-2 block text-sm text-ds-muted">Task 2 counts twice.</span>
          </span>
          <span>
            <span className={TILE_TITLE}>Band calculator</span>
            <span className="mt-1 block text-base text-ds-muted">Work out your overall Writing band.</span>
          </span>
        </Link>
        <Link to="/how-scoring-works" className={TILE}>
          <span aria-hidden="true" className="grid min-h-[76px] grid-cols-2 gap-1.5 text-[13px] font-semibold text-field-ink">
            {[['Task Response', 'bg-ds-primary-soft text-ds-ink'], ['Coherence', 'bg-field-amber'], ['Vocabulary', 'bg-field-mint'], ['Grammar', 'bg-field-lilac']].map(([label, field]) => (
              <span key={label} className={`flex items-center justify-center rounded-[10px] px-1 text-center ${field}`}>{label}</span>
            ))}
          </span>
          <span>
            <span className={TILE_TITLE}>How scoring works</span>
            <span className="mt-1 block text-base text-ds-muted">The four criteria your band is made of.</span>
          </span>
        </Link>
      </div>
    </section>
  );
}
