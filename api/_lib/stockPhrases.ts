/**
 * Stock and over-formal phrases that students memorise from IELTS lists and
 * drop into an essay ("it is readily apparent that", "in this day and age").
 * Found here, in code, instead of left to the model: a list match is the same
 * on every run, so the same essay always gets the same flags.
 *
 * The descriptors count this under Lexical Resource: Band 4 names
 * "inappropriate use of memorised/formulaic chunks", and Bands 5 and 6 name
 * lapses in word choice and appropriacy. It is not a Task Achievement or Task
 * Response matter, and the other criteria are never lowered for it. Edit the
 * list to add a phrase; a phrase the question itself uses is never flagged.
 */
export const STRONG = [
  // Never natural in a student essay: flagged whenever they appear.
  'readily apparent', 'clearly discernible', 'undeniable fact', 'universally acknowledged',
  'unequivocally', 'firm conviction', 'firmly of the opinion', 'paramount importance',
  'it is crystal clear', 'it is a well-known fact', 'it is widely known that', 'it is no secret that',
  'in this day and age', 'since the dawn of time', 'from time immemorial',
  'a plethora of', 'plethora', 'myriad', 'aforementioned', 'delineates', 'zenith',
  'by virtue of the fact', 'garnered considerable attention', 'incumbent upon', 'recapitulate',
  'in summation', 'upon closer examination', 'graphical representation depicts',
  'a double-edged sword', 'a double edged sword', 'last but not least', 'in a nutshell',
  'tip of the iceberg', 'all and sundry', 'a blessing in disguise', 'the be-all and end-all',
  'by leaps and bounds', 'shadow of a doubt', 'each and every', 'the fact of the matter is',
  'it is high time', 'a panacea for', 'indubitably',
] as const;

export const WATCH = [
  // Fine once; a habit when several appear. Flagged together only at WATCH_MIN or more.
  'it is worth noting', 'it is worth mentioning', 'it is interesting to observe',
  'it is imperative to', 'it is crucial to bear in mind', 'it cannot be denied',
  'there is no denying', 'needless to say', 'it goes without saying',
  'in the contemporary world', 'in the modern era of globalisation', "in today's modern world",
  'in the modern world of today', 'from my personal point of view', 'i am inclined to believe',
  'i would like to put forward', 'it is a widely held belief', 'serves to demonstrate',
  'can largely be attributed to the fact', 'of particular significance is the fact',
  'upward trajectory', 'having considered both sides', 'reasonable to posit',
  'issue of considerable magnitude', 'warrants serious consideration',
  'comprehensive overview of', 'becomes evident', 'it is evident from',
] as const;

/** Distinct "watch" phrases needed before they are mentioned at all. */
const WATCH_MIN = 3;

/** At most this many are counted as errors, so one habit cannot sink a criterion on its own. */
export const MAX_COUNTED = 3;

const norm = (t: string) =>
  t.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim();

const hits = (list: readonly string[], text: string, asked: string): string[] => {
  const found: string[] = [];
  // Longest first, so "a plethora of" is reported and "plethora" is not as well.
  for (const p of [...list].sort((a, b) => b.length - a.length)) {
    const needle = ` ${norm(p)} `;
    if (!text.includes(needle) || asked.includes(needle)) continue;
    if (found.some((f) => norm(f).includes(norm(p)))) continue;
    found.push(p);
  }
  return found;
};

/** The always-flagged stock phrases in the essay that are not in the question, each once. */
export function findStockPhrases(essay: string, question = ''): string[] {
  return hits(STRONG, ` ${norm(essay)} `, ` ${norm(question)} `);
}

/** The "watch" phrases, only when there are enough of them to be a habit; [] otherwise. */
export function findTemplateHabit(essay: string, question = ''): string[] {
  const found = hits(WATCH, ` ${norm(essay)} `, ` ${norm(question)} `);
  return found.length >= WATCH_MIN ? found : [];
}

/** The note sent with the essay, or '' when it has none. Exported for scripts/test-stock-phrases.ts. */
export function stockPhraseLine(essay: string, question = ''): string {
  const found = findStockPhrases(essay, question);
  const habit = findTemplateHabit(essay, question);
  if (!found.length && !habit.length) return '';
  const parts: string[] = [];
  if (found.length) {
    const counted = found.slice(0, MAX_COUNTED);
    parts.push(`memorised or over-formal phrases, found by a word list, not by you: ${found.map((p) => `"${p}"`).join(', ')}. Count ${counted.length === found.length ? 'each' : `the first ${MAX_COUNTED}`} once as a word-choice error in evidence.vocabulary.errors (they can never be precise items) and name each in feedback.lexicalResource.issues, quoting the phrase and saying what plain wording to use instead.`);
  }
  if (habit.length) {
    parts.push(`${habit.length} stock openers and linkers that are fine one at a time but, together, read as a memorised template: ${habit.map((p) => `"${p}"`).join(', ')}. Count them together as ONE word-choice error, and name the habit once in feedback.lexicalResource.issues.`);
  }
  return `\nSTOCK PHRASES: ${parts.join(' Also: ')} These are Lexical Resource matters, never Task Achievement or Task Response. Do not lower any other criterion for them, and do not treat the ordinary academic phrases not listed here as errors.`;
}

/**
 * A plainer choice for each stock phrase, and one example sentence that uses
 * it. Shown to the student in the report's table (src/components/report/
 * WordsToUpgrade.tsx). Every phrase in STRONG and WATCH needs an entry: a test
 * in scripts/test-stock-phrases.ts checks this. The example is about an
 * ordinary topic, so the student can copy the pattern, not the sentence.
 */
export const STOCK_BETTER: Record<string, { better: string[]; example: string }> = {
  'readily apparent': { better: ['clear', 'obvious', 'easy to see'], example: 'The benefits of rail travel are clear to anyone who has used it.' },
  'clearly discernible': { better: ['visible', 'noticeable'], example: 'The gap between rich and poor areas is visible in the figures.' },
  'undeniable fact': { better: ['a proven fact', 'the evidence shows'], example: 'The evidence shows that screen time affects sleep.' },
  'universally acknowledged': { better: ['widely accepted', 'most people agree'], example: 'Most people agree that regular exercise improves health.' },
  'unequivocally': { better: ['clearly', 'without doubt', 'definitely'], example: 'Smoking clearly harms the health of both smokers and those around them.' },
  'firm conviction': { better: ['strong belief', 'firm view'], example: 'I hold a strong belief that schools should teach practical skills.' },
  'firmly of the opinion': { better: ['believe', 'am convinced'], example: 'I am convinced that governments should fund public libraries.' },
  'paramount importance': { better: ['essential', 'crucial', 'vital'], example: 'Clean water is essential for every community.' },
  'it is crystal clear': { better: ['it is clear', 'the evidence shows'], example: 'It is clear that traffic has grown faster than new roads.' },
  'it is a well-known fact': { better: ['it is widely known', 'research shows'], example: 'Research shows that children learn languages more easily when they are young.' },
  'it is widely known that': { better: ['many people know that', 'research shows that'], example: 'Many people know that regular sleep improves memory.' },
  'it is no secret that': { better: ['it is clear that', 'many people recognise that'], example: 'Many people recognise that housing costs keep rising.' },
  'in this day and age': { better: ['today', 'at present'], example: 'Today, most families own at least one smartphone.' },
  'since the dawn of time': { better: ['throughout history', 'for centuries'], example: 'Throughout history, people have travelled to trade goods.' },
  'from time immemorial': { better: ['for centuries', 'for a very long time'], example: 'For centuries, farmers have relied on the seasons.' },
  'a plethora of': { better: ['many', 'a wide range of', 'numerous'], example: 'The city offers a wide range of museums and parks.' },
  'plethora': { better: ['range', 'variety', 'large number'], example: 'Students can choose from a large number of courses.' },
  'myriad': { better: ['many', 'countless', 'a wide variety of'], example: 'The internet offers countless ways to learn a language.' },
  'aforementioned': { better: ['these', 'the above', 'mentioned earlier'], example: 'These problems make commuting slow and tiring.' },
  'delineates': { better: ['describes', 'outlines', 'sets out'], example: 'The report outlines the causes of the crisis.' },
  'zenith': { better: ['peak', 'highest point'], example: 'Sales reached their peak in December.' },
  'by virtue of the fact': { better: ['because', 'since'], example: 'Because the town has no train line, residents drive to work.' },
  'garnered considerable attention': { better: ['attracted much attention', 'drew widespread interest'], example: 'The new policy drew widespread interest from parents.' },
  'incumbent upon': { better: ['should', 'the responsibility of'], example: 'Governments should protect the air that people breathe.' },
  'recapitulate': { better: ['summarise', 'sum up'], example: 'To sum up, both options have clear costs.' },
  'in summation': { better: ['in short', 'overall'], example: 'Overall, the benefits outweigh the costs.' },
  'upon closer examination': { better: ['on a closer look', 'when examined'], example: 'When the figures are examined, the gap is smaller than it seems.' },
  'graphical representation depicts': { better: ['the chart shows', 'the graph shows'], example: 'The chart shows that car ownership rose sharply after 2000.' },
  'a double-edged sword': { better: ['both an advantage and a problem', 'a mixed blessing'], example: 'Social media helps people connect, but it can also harm their privacy.' },
  'a double edged sword': { better: ['both an advantage and a problem', 'a mixed blessing'], example: 'Social media helps people connect, but it can also harm their privacy.' },
  'last but not least': { better: ['finally', 'lastly'], example: 'Finally, cost matters: cheaper homes help young families.' },
  'in a nutshell': { better: ['in short', 'briefly'], example: 'In short, the plan is affordable but slow.' },
  'tip of the iceberg': { better: ['a small part of', 'only a sign of'], example: 'Traffic jams are only a sign of a deeper problem.' },
  'all and sundry': { better: ['everyone', 'all people'], example: 'Everyone in the village benefits from the new well.' },
  'a blessing in disguise': { better: ['a benefit despite the problems', 'a helpful result'], example: 'The closure of the factory led to new jobs in services.' },
  'the be-all and end-all': { better: ['the most important thing', 'the main goal'], example: 'Grades matter, but they are not the main goal of learning.' },
  'by leaps and bounds': { better: ['rapidly', 'considerably'], example: 'Online shopping has grown rapidly over the past decade.' },
  'shadow of a doubt': { better: ['doubt', 'question'], example: 'The results leave little room for doubt.' },
  'each and every': { better: ['every', 'all'], example: 'Every student should have access to a computer.' },
  'the fact of the matter is': { better: ['in fact', 'the truth is'], example: 'In fact, many workers prefer shorter hours.' },
  'it is high time': { better: ['it is time', 'action is needed'], example: 'It is time for governments to act on air pollution.' },
  'a panacea for': { better: ['a solution to', 'a cure for'], example: 'Better schools are not a complete solution to poverty.' },
  'indubitably': { better: ['certainly', 'clearly'], example: 'Technology has certainly changed how people work.' },
  'it is worth noting': { better: ['note that', 'notably'], example: 'Notably, the cost fell by a third in just two years.' },
  'it is worth mentioning': { better: ['also', 'in addition'], example: 'In addition, the new line will cut journey times.' },
  'it is interesting to observe': { better: ['interestingly', 'surprisingly'], example: 'Surprisingly, women now outnumber men at university.' },
  'it is imperative to': { better: ['we must', 'it is necessary to'], example: 'Governments must act before the water supply runs out.' },
  'it is crucial to bear in mind': { better: ['remember that', 'consider that'], example: 'Remember that a new road can increase traffic, not reduce it.' },
  'it cannot be denied': { better: ['clearly', 'it is true that'], example: 'It is true that technology has made work faster.' },
  'there is no denying': { better: ['it is clear that', 'the facts show that'], example: 'The facts show that wages have not kept pace with rent.' },
  'needless to say': { better: ['obviously', 'of course'], example: 'Of course, healthy food costs more in small shops.' },
  'it goes without saying': { better: ['clearly', 'obviously'], example: 'Clearly, good teachers make a difference.' },
  'in the contemporary world': { better: ['today', 'at present'], example: 'Today, many jobs depend on computers.' },
  'in the modern era of globalisation': { better: ['in a global economy', 'as trade grows'], example: 'As trade grows, many firms sell to customers abroad.' },
  "in today's modern world": { better: ['today', 'at present'], example: 'Today, most people carry a phone everywhere.' },
  'in the modern world of today': { better: ['today', 'now'], example: 'Now, more people work from home than ever before.' },
  'from my personal point of view': { better: ['in my view', 'I think'], example: 'In my view, parks should be free for everyone.' },
  'i am inclined to believe': { better: ['I believe', 'I think'], example: 'I believe that cities should limit car use.' },
  'i would like to put forward': { better: ['I argue', 'I suggest'], example: 'I suggest that schools start later in the morning.' },
  'it is a widely held belief': { better: ['many people believe', 'most people think'], example: 'Many people believe that homework helps children learn.' },
  'serves to demonstrate': { better: ['shows', 'proves'], example: 'The results show that the programme works.' },
  'can largely be attributed to the fact': { better: ['is mainly because', 'is largely caused by'], example: 'The rise in sales is mainly because of lower prices.' },
  'of particular significance is the fact': { better: ['what matters most is', 'most important is'], example: 'What matters most is that people can afford to live near work.' },
  'upward trajectory': { better: ['upward trend', 'growth'], example: 'Tourism has risen steadily since 2015.' },
  'having considered both sides': { better: ['weighing both sides', 'on balance'], example: 'On balance, the benefits seem greater than the costs.' },
  'reasonable to posit': { better: ['reasonable to suggest', 'likely'], example: 'It is likely that prices will rise next year.' },
  'issue of considerable magnitude': { better: ['a major issue', 'a serious problem'], example: 'Water shortage is a serious problem in many countries.' },
  'warrants serious consideration': { better: ['needs serious thought', 'should be taken seriously'], example: 'This problem should be taken seriously by city planners.' },
  'comprehensive overview of': { better: ['a full look at', 'a summary of'], example: 'The table gives a full summary of spending by year.' },
  'becomes evident': { better: ['is clear', 'can be seen'], example: 'The benefit is clear after five years.' },
  'it is evident from': { better: ['the data shows', 'we can see from'], example: 'The data shows that most students use buses.' },
};

export interface StockHit {
  /** The phrase as listed in STRONG or WATCH. */
  phrase: string;
  /** 'stock' is always flagged; 'habit' is a watch phrase, shown only when it forms a template. */
  kind: 'stock' | 'habit';
  count: number;
  /** The first sentence it appears in, split around the phrase as written. */
  before: string;
  match: string;
  after: string;
  better: string[];
  example: string;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Words may be split by a space or a hyphen; a phrase is a whole run of words.
const phraseSource = (phrase: string) =>
  `(?<![\\p{L}'])${phrase.split(/[\s-]+/).map(escapeRe).join('[\\s-]+')}(?![\\p{L}'])`;

/**
 * The stock and template phrases the essay uses, most used first, each with
 * its first sentence and a plainer choice. Uses the same lists and the same
 * question rule as stockPhraseLine above.
 */
export function stockHits(essay: string, question = ''): StockHit[] {
  const text = essay.replace(/[‘’]/g, "'");
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim());
  const listed: { phrase: string; kind: StockHit['kind'] }[] = [
    ...findStockPhrases(essay, question).map((phrase) => ({ phrase, kind: 'stock' as const })),
    ...findTemplateHabit(essay, question).map((phrase) => ({ phrase, kind: 'habit' as const })),
  ];
  return listed
    .map(({ phrase, kind }) => {
      const source = phraseSource(phrase);
      const count = [...text.matchAll(new RegExp(source, 'giu'))].length;
      const first = sentences.find((s) => new RegExp(source, 'iu').test(s)) ?? '';
      const at = new RegExp(source, 'iu').exec(first);
      const entry = STOCK_BETTER[phrase];
      return {
        phrase,
        kind,
        count,
        before: at ? first.slice(0, at.index) : first,
        match: at ? at[0] : '',
        after: at ? first.slice(at.index + at[0].length) : '',
        better: entry.better,
        example: entry.example,
      };
    })
    .filter((h) => h.count > 0)
    .sort((a, b) => b.count - a.count);
}
