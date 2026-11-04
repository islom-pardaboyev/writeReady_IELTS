// Four small pictures of the writing modes for the home page: each one draws
// the real screen (its bars, its words, its buttons) in SVG, in the site's own
// colours, so it reads in light and dark and scales without blur.
//
// The pieces carry data attributes that the home page animates with GSAP:
//   data-line  a grey line that is "written" from the left
//   data-bar   a chart bar that grows from the baseline
//   data-wipe  text that is typed in by a clip
//   data-pop   a control that appears
//   data-caret a blinking text cursor
// Nothing here moves by itself; with reduced motion the pictures simply stand.

const C = {
  card: 'var(--bg-card)',
  sub: 'var(--bg-subtle)',
  bd: 'var(--border-color)',
  bd2: 'var(--border-strong)',
  ink: 'var(--text-primary)',
  t2: 'var(--text-secondary)',
  brand: 'var(--ink-blue-solid)',
};

const AGES = [
  [18, 23],
  [21, 26],
  [24, 30],
  [29, 34],
  [33, 38],
  [41, 47],
];

/** The Task 1 sample chart: men and women by age, as in the sample-answer questions. */
function Bars({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const gw = w / AGES.length;
  const bw = gw * 0.3;
  const max = 50;
  return (
    <g>
      {[0, 25, 50].map((v) => (
        <line key={v} x1={x} x2={x + w} y1={y + h - (v / max) * h} y2={y + h - (v / max) * h} stroke={C.bd} />
      ))}
      {AGES.map(([m, f], i) => {
        const x0 = x + i * gw + gw * 0.17;
        const hm = (m / max) * h;
        const hf = (f / max) * h;
        return (
          <g key={i}>
            <rect data-bar x={x0} y={y + h - hm} width={bw} height={hm} rx="1.5" fill={C.brand} />
            <rect data-bar x={x0 + bw + 2} y={y + h - hf} width={bw} height={hf} rx="1.5" fill="#f59e0b" />
          </g>
        );
      })}
    </g>
  );
}

/** Answer text as lines of different length; GSAP draws them one after another. */
function Lines({ x, y, widths, gap = 13, fill = C.bd2 }: { x: number; y: number; widths: number[]; gap?: number; fill?: string }) {
  return (
    <g>
      {widths.map((w, i) => (
        <rect key={i} data-line x={x} y={y + i * gap} width={w} height="5" rx="2.5" fill={fill} />
      ))}
    </g>
  );
}

const SVG_CLASS = 'block h-auto w-full';

export function MockScreen() {
  return (
    <svg viewBox="0 0 560 350" className={SVG_CLASS} role="img" aria-label="The Mock Exam screen: a question and chart on the left, the answer box on the right, a 59:59 clock.">
      <rect width="560" height="350" fill={C.card} />
      <text x="18" y="25" fontSize="8.5" fontWeight="600" letterSpacing="1.6" fill={C.t2}>WRITEREADY</text>
      <text x="92" y="25" fontSize="10" fill={C.ink}>Mock Exam</text>
      <circle cx="262" cy="21" r="5.5" fill="none" stroke={C.ink} strokeWidth="1.4" />
      <text x="274" y="26" fontSize="13" fontWeight="700" fill={C.ink} className="font-mono">59:59</text>
      <rect x="502" y="10" width="22" height="22" rx="5" fill="none" stroke={C.bd2} />
      <rect x="530" y="10" width="22" height="22" rx="5" fill="none" stroke={C.bd2} />
      <line x1="0" x2="560" y1="40" y2="40" stroke={C.bd} />
      <rect x="14" y="50" width="532" height="42" fill={C.sub} />
      <text x="26" y="68" fontSize="10.5" fontWeight="700" fill={C.ink}>Part 1</text>
      <text x="26" y="83" fontSize="9" fill={C.ink}>You should spend about 20 minutes on this task. Write at least 150 words.</text>
      <g fontSize="8.5" fontWeight="700" fill={C.ink}>
        <text x="16" y="112">The bar chart below shows the percentage of adults who were</text>
        <text x="16" y="125">physically inactive in Australia in 2010, by age group and</text>
        <text x="16" y="138">gender. Summarise the information by selecting and reporting.</text>
      </g>
      <rect x="14" y="150" width="258" height="160" rx="9" fill={C.sub} stroke={C.bd} />
      <Bars x={30} y={164} w={228} h={130} />
      <rect x="279" y="100" width="5" height="212" fill={C.bd2} opacity="0.5" />
      <rect x="296" y="102" width="250" height="196" fill={C.card} stroke={C.ink} strokeOpacity="0.5" />
      <Lines x={308} y={118} widths={[222, 214, 226, 190, 218, 120]} gap={16} />
      <rect data-caret x="430" y="198" width="1.5" height="11" fill={C.ink} />
      <text x="546" y="314" textAnchor="end" fontSize="9" fill={C.ink}>Words: 0</text>
      <rect data-pop x="472" y="262" width="34" height="26" rx="3" fill={C.bd} />
      <rect data-pop x="512" y="262" width="34" height="26" rx="3" fill="#262626" />
      <path d="M524 275h10m-4-4 4 4-4 4" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="0" x2="560" y1="324" y2="324" stroke={C.bd} />
      <line x1="0" x2="280" y1="324" y2="324" stroke={C.ink} strokeWidth="2.5" />
      <text x="18" y="341" fontSize="10.5" fontWeight="700" fill={C.ink}>Part 1</text>
      <text x="298" y="341" fontSize="10.5" fill={C.t2}>Part 2</text>
      <text x="336" y="341" fontSize="8.5" fill={C.t2}>0 of 1</text>
    </svg>
  );
}

export function PracticeScreen() {
  return (
    <svg viewBox="0 0 560 350" className={SVG_CLASS} role="img" aria-label="The Practice screen: Task 1 and Task 2 tabs, the question with its chart, and an answer box with a word counter.">
      <rect width="560" height="350" fill={C.card} />
      <text x="18" y="25" fontSize="8.5" fontWeight="600" letterSpacing="1.6" fill={C.t2}>WRITEREADY</text>
      <text x="92" y="25" fontSize="10.5" fontWeight="500" fill={C.ink}>Practice Mode</text>
      <text x="228" y="26" fontSize="12" fontWeight="700" fill={C.ink} className="font-mono">0:04</text>
      <rect x="266" y="21" width="52" height="4" rx="2" fill={C.bd} />
      <text x="326" y="26" fontSize="8.5" fill={C.t2}>aim for 20 min</text>
      <rect x="400" y="10" width="64" height="22" rx="5" fill="none" stroke={C.bd2} />
      <text x="432" y="25" textAnchor="middle" fontSize="8.5" fontWeight="600" fill={C.ink}>New question</text>
      <rect x="494" y="10" width="52" height="22" rx="6" fill={C.brand} />
      <text x="520" y="25" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">Finish</text>
      <line x1="0" x2="560" y1="42" y2="42" stroke={C.bd} />
      <rect x="14" y="52" width="54" height="22" rx="11" fill={C.brand} />
      <text x="41" y="67" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff">Task 1</text>
      <text x="92" y="67" fontSize="9.5" fill={C.t2}>Task 2</text>
      <text x="146" y="67" fontSize="8.5" fill={C.ink}>Write at least <tspan fontWeight="700">150 words</tspan>. The time target is only a guide.</text>
      <line x1="0" x2="560" y1="82" y2="82" stroke={C.bd} />
      <rect x="14" y="94" width="256" height="58" fill="none" stroke={C.bd} />
      <g fontSize="8" fontWeight="700" fill={C.ink}>
        <text x="24" y="110">The bar chart below shows the percentage of adults</text>
        <text x="24" y="122">who were physically inactive in Australia in 2010,</text>
        <text x="24" y="134">by age group and gender. Summarise the information.</text>
      </g>
      <rect x="14" y="162" width="256" height="138" rx="9" fill={C.sub} stroke={C.bd} />
      <Bars x={30} y={174} w={226} h={110} />
      <rect x="14" y="308" width="256" height="26" rx="8" fill="none" stroke={C.bd2} strokeDasharray="3 3" />
      <text x="26" y="324" fontSize="9" fontWeight="700" fill={C.ink}>Plan your answer</text>
      <rect x="274" y="82" width="4" height="268" fill={C.bd} />
      <Lines x={296} y={104} widths={[236, 226, 240, 200, 232, 214, 238, 150]} gap={17} />
      <rect data-caret x="450" y="224" width="1.5" height="11" fill={C.ink} />
      <line x1="278" x2="560" y1="322" y2="322" stroke={C.bd} />
      <rect x="296" y="332" width="86" height="4" rx="2" fill={C.bd} />
      <text x="392" y="338" fontSize="8.5" fill={C.t2}>0 / 150 words</text>
    </svg>
  );
}

export function QuickScreen() {
  const card = (x: number, task: 1 | 2, text: string[], min: string) => (
    <g data-pop>
      <rect x={x} y="156" width="196" height="168" rx="13" fill={C.card} stroke={C.bd} />
      <rect x={x + 14} y="170" width="26" height="26" rx="8" fill={C.sub} />
      {task === 1 ? (
        <path d={`M${x + 22} 189v-8m5 8v-12m5 12v-5`} stroke={C.brand} strokeWidth="1.8" strokeLinecap="round" fill="none" />
      ) : (
        <path d={`M${x + 21} 190l1.5-5 8-8 3.5 3.5-8 8z`} stroke={C.brand} strokeWidth="1.5" strokeLinejoin="round" fill="none" />
      )}
      <text x={x + 14} y="216" fontSize="13" fontWeight="800" fill={C.ink}>Task {task}</text>
      <text x={x + 14} y="231" fontSize="8" fill={C.t2}>{text[0]}</text>
      <text x={x + 14} y="242" fontSize="8" fill={C.t2}>{text[1]}</text>
      <rect x={x + 14} y="254" width="168" height="26" rx="8" fill={C.sub} />
      <rect x={x + 17} y="257" width="76" height="20" rx="6" fill={C.card} />
      <text x={x + 55} y="271" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={C.ink}>No timer</text>
      <text x={x + 138} y="271" textAnchor="middle" fontSize="8.5" fontWeight="600" fill={C.t2}>{min}</text>
      <rect x={x + 14} y="288" width="168" height="26" rx="9" fill={C.brand} />
      <text x={x + 98} y="305" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff">Start Task {task} ›</text>
    </g>
  );
  return (
    <svg viewBox="0 0 560 350" className={SVG_CLASS} role="img" aria-label="The Quick Write start screen: choose Task 1 or Task 2, with or without a timer.">
      <rect width="560" height="350" fill={C.card} />
      <rect data-pop x="252" y="26" width="56" height="56" rx="16" fill={C.brand} />
      <path d="M284 40l-12 17h9l-3 13 12-17h-9z" fill="#fff" />
      <text x="280" y="112" textAnchor="middle" fontSize="23" fontWeight="800" fill={C.ink}>Quick Write</text>
      <text x="280" y="134" textAnchor="middle" fontSize="10" fill={C.t2}>One task, one question. Pick a task and whether you want the clock.</text>
      {card(80, 1, ['Describe a graph, chart, diagram or map.', 'At least 150 words.'], '20 minutes')}
      {card(284, 2, ['Respond to an argument or opinion question.', 'At least 250 words.'], '40 minutes')}
    </svg>
  );
}

export function RelaxScreen() {
  return (
    <svg viewBox="0 0 560 350" className={SVG_CLASS} role="img" aria-label="The Relax set-up screen: type or paste your own Task 1 question and upload a chart.">
      <rect width="560" height="350" fill={C.sub} />
      <rect x="0" y="0" width="560" height="34" fill={C.card} />
      <text x="18" y="21" fontSize="8.5" fontWeight="600" letterSpacing="1.6" fill={C.t2}>WRITEREADY</text>
      <text x="92" y="21" fontSize="10" fontWeight="500" fill={C.ink}>Relax Mode</text>
      <text x="152" y="21" fontSize="10" fill={C.t2}>Task 1 setup</text>
      <rect data-pop x="100" y="48" width="360" height="288" rx="5" fill={C.card} stroke={C.bd} />
      <text x="124" y="74" fontSize="8.5" fontWeight="600" fill={C.t2}>Task 1</text>
      <text x="124" y="95" fontSize="18" fontWeight="800" fill={C.ink}>Set up your prompt</text>
      <text x="124" y="111" fontSize="8.5" fill={C.t2}>Enter the question and optionally upload a chart or diagram.</text>
      <text x="124" y="136" fontSize="9" fontWeight="700" fill={C.ink}>Task 1 prompt</text>
      <rect x="124" y="143" width="312" height="52" rx="6" fill={C.card} stroke={C.bd2} />
      <clipPath id="relax-type"><rect data-wipe x="130" y="148" width="300" height="44" /></clipPath>
      <g clipPath="url(#relax-type)" fontSize="8.5" fill={C.ink}>
        <text x="132" y="162">The chart below shows the percentage of adults who were</text>
        <text x="132" y="175">physically inactive in Australia in 2010, by age group and</text>
        <text x="132" y="188">gender. Summarise the information by selecting…</text>
      </g>
      <rect data-caret x="324" y="180" width="1.5" height="10" fill={C.ink} />
      <text x="124" y="214" fontSize="9" fontWeight="700" fill={C.ink}>Chart / diagram <tspan fontWeight="400" fill={C.t2}>(optional)</tspan></text>
      <rect x="124" y="221" width="312" height="58" rx="6" fill="none" stroke={C.bd2} strokeWidth="1.5" strokeDasharray="4 4" />
      <path d="M280 236v14m-5-9 5-5 5 5m-12 11h14" fill="none" stroke={C.t2} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <text x="280" y="268" textAnchor="middle" fontSize="8.5" fill={C.t2}>Click to upload an image</text>
      <rect x="124" y="294" width="212" height="28" rx="9" fill={C.brand} />
      <text x="230" y="312" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">Start writing</text>
      <rect x="346" y="294" width="64" height="28" rx="9" fill="none" stroke={C.bd2} />
      <text x="378" y="312" textAnchor="middle" fontSize="10" fontWeight="600" fill={C.ink}>Back</text>
    </svg>
  );
}
