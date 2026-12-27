import { useEffect, useState } from 'react';

/*
 * The home page's working exam screen: the Mock exam's layout in small, with an
 * example answer typing itself until the visitor clicks in and writes. It is a
 * picture to try, not the exam: the real screen is pages/writing/Mock.tsx, and
 * nothing written here is kept. White in both themes, as the exam screen is.
 */

const SAMPLE =
  'The bar chart compares the share of households in England and Wales that owned or rented their homes from 1918 to 2011. Overall, renting fell sharply, while owning became the most common choice after 1971.';

/** Owned and rented households, percent, by census year. */
const YEARS = [1918, 1939, 1953, 1961, 1971, 1981, 1991, 2001, 2011];
const OWNED = [23, 32, 32, 42, 50, 58, 68, 69, 64];

const SIZES = [
  { label: 'Regular', px: 16 },
  { label: 'Large', px: 19 },
  { label: 'Extra large', px: 22 },
];

const count = (text: string) => text.trim().match(/\S+/g)?.length ?? 0;
const clockText = (secs: number) => `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
const RING = 'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#4f46e5]';

function Chart() {
  const bar = (percent: number) => ({ y: 340 - percent * 2.8, height: percent * 2.8 });
  return (
    <div className="overflow-hidden rounded-[17px] border border-[#e5e7eb]">
      <svg role="img" aria-label="Bar chart: households by type of tenure in England and Wales, 1918 to 2011" viewBox="0 0 600 400" className="block h-auto w-full" fontFamily="Arial, sans-serif" fontSize="12" fontWeight="400" fill="#333333">
        <text x="300" y="28" fontSize="15" fontWeight="700" textAnchor="middle" fill="#222222">Households by type of tenure, England and Wales</text>
        {[0, 20, 40, 60, 80, 100].map((v) => (
          <g key={v}>
            <path d={`M50 ${340 - v * 2.8}H580`} stroke="#dddddd" />
            <text x="42" y={344 - v * 2.8} textAnchor="end">{v}%</text>
          </g>
        ))}
        {YEARS.map((year, i) => {
          const x = 59.8 + i * 58.9;
          return (
            <g key={year}>
              <rect x={x} width="19.6" fill="#2f5597" {...bar(OWNED[i])} />
              <rect x={x + 19.6} width="19.6" fill="#c55a11" {...bar(100 - OWNED[i])} />
              <text x={x + 19.6} y="360" textAnchor="middle">{year}</text>
            </g>
          );
        })}
        <rect x="190" y="372" width="12" height="12" fill="#2f5597" /><text x="208" y="382">Owned</text>
        <rect x="300" y="372" width="12" height="12" fill="#c55a11" /><text x="318" y="382">Rented</text>
      </svg>
    </div>
  );
}

export function ExamDemo() {
  const [live, setLive] = useState(false);
  const [typed, setTyped] = useState(96);
  const [part, setPart] = useState<1 | 2 | 3>(1);
  const [one, setOne] = useState('');
  const [two, setTwo] = useState('');
  const [secs, setSecs] = useState(3600);
  const [size, setSize] = useState(0);
  const [options, setOptions] = useState(false);

  // The clock runs, and until the visitor writes, the example types itself.
  // With reduced motion both stand still and the example is simply there.
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (still && !live) return;
    const id = window.setInterval(() => setSecs((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [still, live]);
  useEffect(() => {
    if (live || still) return;
    const id = window.setInterval(() => setTyped((n) => Math.min(SAMPLE.length, n + 1)), 70);
    return () => window.clearInterval(id);
  }, [live, still]);

  const first = live ? one : still ? SAMPLE : SAMPLE.slice(0, typed);
  const text = part === 2 ? two : first;
  const fontSize = SIZES[size].px;

  const begin = () => {
    if (live) return;
    setLive(true);
    setSecs(3600);
    setOne('');
  };

  const tab = (n: 1 | 2) =>
    `h-[54px] cursor-pointer border-0 border-t-[3px] border-solid bg-white text-left font-[inherit] text-base ${part === n ? 'border-t-[#262626] font-bold text-[#0f172a]' : 'border-t-white font-normal text-[#475569]'} ${RING}`;

  return (
    <div className="@container w-full overflow-hidden rounded-[14px] bg-white text-left font-[Arial,'Helvetica_Neue',Helvetica,sans-serif] leading-normal text-[#0f172a] shadow-[0_24px_60px_rgb(20_19_43/0.28)] [color-scheme:light]">
      <div className="grid h-14 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center border-b border-[#b8b8cf]">
        <p className="m-0 flex items-center gap-3 whitespace-nowrap pl-4">
          <span className="hidden text-[11.2px] font-bold tracking-[0.18em] text-[#334155] @[720px]:inline">WRITEREADY</span>
          <span className="text-sm text-black">Mock Exam</span>
        </p>
        <p className="m-0 flex items-center gap-[7px] text-base font-bold tabular-nums text-black">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
          {clockText(secs)}
        </p>
        <div className="flex h-full justify-end">
          <button type="button" onClick={() => setOptions((o) => !o)} aria-label="Text size options" aria-expanded={options} className={`flex h-full w-[53px] cursor-pointer items-center justify-center border-0 bg-black/5 p-0 text-black ${RING}`}>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
        </div>
      </div>
      {options && (
        <div role="group" aria-label="Text size" className="flex flex-wrap items-center justify-end gap-2 border-b border-[#b8b8cf] px-4 py-2.5 text-[15px]">
          <span className="mr-1.5">Text size</span>
          {SIZES.map((z, i) => (
            <button key={z.label} type="button" onClick={() => setSize(i)} aria-pressed={size === i} className={`min-h-11 cursor-pointer border border-[#0f172a] px-4 font-[inherit] text-sm font-bold ${size === i ? 'bg-[#0f172a] text-white' : 'bg-white text-[#0f172a]'} ${RING}`}>
              {z.label}
            </button>
          ))}
        </div>
      )}

      {part !== 3 ? (
        <>
          <div className="mx-4 mb-3 mt-4 rounded border border-[#cbd5e1] bg-[#f1f5f9] px-[17px] py-3 text-base leading-[26px]">
            <strong>Part {part}</strong>
            <br />
            {part === 2
              ? 'You should spend about 40 minutes on this task. Write at least 250 words.'
              : 'You should spend about 20 minutes on this task. Write at least 150 words.'}
          </div>
          <div className="grid grid-cols-1 @[720px]:grid-cols-[minmax(0,1fr)_12px_minmax(0,.98fr)]">
            <div style={{ fontSize }} className="min-w-0 px-4 pb-4 pt-1 font-bold leading-[1.65] text-[#111827] @[720px]:px-5 @[720px]:pb-5">
              {part === 1 ? (
                <>
                  <p className="m-0 mb-[18px]">The chart below shows the percentage of households in owned and rented accommodation in England and Wales between 1918 and 2011.</p>
                  <p className="m-0 mb-[18px]">Summarise the information by selecting and reporting the main features, and make comparisons where relevant.</p>
                  <Chart />
                </>
              ) : (
                <>
                  <p className="m-0 mb-[18px]">Some people think that people who choose a job early and keep doing it are more likely to get a satisfying career life than those who frequently change jobs.</p>
                  <p className="m-0 mb-[18px]">To what extent do you agree or disagree?</p>
                  <p className="m-0 font-normal">Give reasons for your answer and include any relevant examples from your own knowledge or experience.</p>
                </>
              )}
            </div>
            <div aria-hidden="true" className="hidden justify-center @[720px]:flex"><span className="w-1.5 bg-[#cbd5e1]" /></div>
            <div className="flex min-w-0 flex-col px-3.5 pb-3.5 @[720px]:pb-5 @[720px]:pl-7 @[720px]:pr-10 @[720px]:pt-1">
              <textarea
                aria-label="Try writing here (nothing is saved)"
                value={text}
                onChange={(e) => (part === 2 ? setTwo(e.target.value) : setOne(e.target.value))}
                onFocus={begin}
                spellCheck={false}
                style={{ fontSize }}
                className="box-border min-h-[200px] w-full flex-auto resize-none rounded-[3px] border border-[#a3a3bd] bg-white px-4 py-3.5 font-[inherit] leading-[1.6] text-black @[720px]:min-h-[420px] focus-visible:outline-2 focus-visible:outline-[#4f46e5]"
              />
              <p className="m-0 mt-2 flex justify-between gap-3 text-sm">
                <span className="text-[#475569]">{live ? '' : 'Example. Click to write your own.'}</span>
                <span className="whitespace-nowrap">Words: {count(text)}</span>
              </p>
              <div className="mt-4 flex justify-end gap-1">
                <button type="button" onClick={() => setPart(1)} aria-label="Previous part" className={`flex h-[55px] w-14 cursor-pointer items-center justify-center border-0 p-0 text-white ${part === 2 ? 'bg-black' : 'bg-[#dddddd]'} ${RING}`}>
                  <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
                </button>
                <button type="button" onClick={() => setPart(part === 1 ? 2 : 3)} aria-label="Next part" className={`flex h-[55px] w-14 cursor-pointer items-center justify-center border-0 bg-black p-0 text-white ${RING}`}>
                  <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="box-border min-h-[420px] px-5 py-8 text-base">
          <p className="m-0 mb-1.5 text-[22px] font-bold">Check your answers</p>
          <p className="m-0 mb-5">Look at both parts before you submit.</p>
          <div className="max-w-[640px] border-t border-[#cbd5e1]">
            {([[1, count(first), 150], [2, count(two), 250]] as const).map(([n, words, min]) => (
              <div key={n} className="flex items-center justify-between gap-4 border-b border-[#cbd5e1] py-3">
                <span><strong>Part {n}</strong><br />{words} words of at least {min}</span>
                <button type="button" onClick={() => setPart(n)} className={`min-h-11 cursor-pointer border border-[#0f172a] bg-white px-4 font-[inherit] text-sm font-bold text-[#0f172a] ${RING}`}>Go to Part {n}</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_77px] border-t border-[#e2e8f0]">
        <button type="button" onClick={() => setPart(1)} className={`${tab(1)} px-5`}>Part 1</button>
        <button type="button" onClick={() => setPart(2)} className={`${tab(2)} px-5 @[720px]:px-[39px]`}>
          Part 2 <span className="ml-2 text-[13px] font-normal text-[#64748b]">{count(two) > 0 ? 1 : 0} of 1</span>
        </button>
        <button type="button" onClick={() => setPart(3)} aria-label="Check your answers" className={`flex h-[54px] cursor-pointer items-center justify-center border-0 border-l border-solid border-[#b8b8cf] bg-[#efefef] p-0 text-black ${RING}`}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
        </button>
      </div>
    </div>
  );
}
