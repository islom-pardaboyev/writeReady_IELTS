import type {
  EnhancedFeedbackResult,
  GrammarPoint,
  SentenceAnalysis,
  SentenceIssueType,
  TopicCollocation,
  VocabItem,
} from '../../types';
import { countWords } from '@/lib/wordCount';

// The example report on /sample-report: one made-up Task 2 essay and the
// report made from it, written by hand from the design (Feedback Report.dc.html).
// Nothing here comes from a real student or from an AI run.

export const SAMPLE_QUESTION =
  'Some people think university students should pay the full cost of their studies. Others believe higher education should be free for everyone. Discuss both views and give your own opinion.';

interface Line {
  /** Paragraph index, 0 to 3. */
  p: number;
  type: SentenceIssueType;
  text: string;
  /** The better version; absent for a strength. */
  fix?: string;
  why: string;
}

const LINES: Line[] = [
  { p: 0, type: 'word_choice', text: 'In recent years, the cost of higher education has become a hot topic in many countries.', fix: 'In recent years, the cost of higher education has become a widely debated issue in many countries.', why: '"Hot topic" is informal. Academic writing needs a neutral phrase.' },
  { p: 0, type: 'word_choice', text: 'Some people argue that students should pay all the money for their university, while others believe the government must cover it.', fix: 'Some people argue that students should cover the full cost of their tuition, while others believe the state should fund it.', why: '"Pay all the money for their university" is vague. Use topic words like "tuition" and "fund".' },
  { p: 0, type: 'ok', text: 'In this essay I will discuss both views and explain why I think the cost should be shared.', why: 'Clear thesis: you state both views and give your own position.' },
  { p: 1, type: 'ok', text: 'On the one hand, there are reasons why students should pay for their own studies.', why: 'Good topic sentence. The reader knows what this paragraph is about.' },
  { p: 1, type: 'structure', text: 'Firstly, a degree gives a person a better salary in the future, so it is fair that they invest in themselves.', fix: 'Firstly, graduates usually earn higher salaries, so it is fair for them to invest in their own education.', why: 'The sentence is wordy. "Graduates" is shorter and more precise than "a degree gives a person".' },
  { p: 1, type: 'grammar', text: 'Secondly, when students pay money, they are more serious about there lessons and they do not waste time.', fix: 'Secondly, when students pay tuition fees, they take their lessons more seriously and do not waste time.', why: '"There" should be "their" (possessive). "Pay money" repeats an idea already clear from context.' },
  { p: 1, type: 'coherence', text: 'For example, in my country many students who study for free skip classes and do not care about their marks.', fix: 'For example, in my country some students who study for free skip classes and show little interest in their grades.', why: '"Many students" is a strong generalisation. Softening it ("some") makes the example more convincing.' },
  { p: 1, type: 'ok', text: 'As a result, public money is wasted on people who are not ready to study.', why: 'Good linking: "As a result" connects your example to its consequence.' },
  { p: 2, type: 'grammar', text: 'On the other hand, free education has many advantages for the society.', fix: 'On the other hand, free education has many advantages for society.', why: 'Use "society" without "the" when you mean society in general.' },
  { p: 2, type: 'ok', text: 'If the government pays, talented young people from poor families can also go to university.', why: 'Strong, specific reason supported by a clear condition.' },
  { p: 2, type: 'grammar', text: 'This make the society more equal and the country gets more qualified doctors, engineers and teachers.', fix: 'This makes society more equal, and the country gains more qualified doctors, engineers and teachers.', why: 'Subject–verb agreement: "This" is singular, so use "makes". Add a comma before "and" joining two clauses.' },
  { p: 2, type: 'coherence', text: 'Moreover, educated people pay more taxes later, so the government gets the money back in the long term.', fix: 'Moreover, graduates tend to pay higher taxes, so public investment in education is repaid in the long term.', why: 'Make the link to your argument clearer: the point is that funding education pays for itself.' },
  { p: 2, type: 'ok', text: 'Countries such as Germany and Finland offer free university and they have strong economies.', why: 'Real-world examples make your argument more persuasive.' },
  { p: 3, type: 'ok', text: 'In conclusion, both sides have strong arguments.', why: 'A clear signal that the conclusion begins.' },
  { p: 3, type: 'structure', text: 'In my opinion, the best solution is that the government pays a big part of the cost and students pay a small part, because this way education stays open for everyone and students still value it.', fix: 'In my opinion, the state should fund most of the cost while students contribute a smaller share. This keeps education accessible and ensures students still value it.', why: 'One long sentence carries two ideas. Split it, and replace "big part / small part" with "most of / a smaller share".' },
];

const at = (i: number): string => LINES[i].fix ?? LINES[i].text;

// Paragraphs are the sentences of each paragraph, joined with a space.
const PARAGRAPHS = [0, 1, 2, 3].map((p) => LINES.filter((l) => l.p === p).map((l) => l.text).join(' '));

export const SAMPLE_ESSAY = PARAGRAPHS.join('\n\n');

const MODEL_ESSAY = [
  'The cost of university education is a widely debated issue. While some argue that students should bear the full cost of their degrees, others believe higher education should be funded entirely by the state. In my view, the most effective approach is for the cost to be shared.',
  'Those who favour student-funded education point out that graduates usually earn considerably more than non-graduates, so it is reasonable for them to invest in their own future. Paying tuition fees may also encourage students to take their studies more seriously. In my country, for instance, some students on free places regularly miss lectures, which suggests public funds are not always used efficiently.',
  'On the other hand, free higher education brings clear benefits to society. It allows talented young people from low-income families to attend university, which promotes social mobility and produces more qualified doctors, engineers and teachers. Furthermore, graduates tend to pay higher taxes, so the state eventually recovers much of its investment. Germany and Finland, for example, offer tuition-free university and maintain strong economies.',
  'In conclusion, both positions have merit. I believe the state should cover most of the cost while students contribute a smaller share. This keeps university accessible to everyone and ensures that students still value their education.',
];

const sentenceAnalysis: SentenceAnalysis[] = LINES.map((l) => ({
  sentence: l.text,
  type: l.type,
  feedback: l.why,
  improved: l.fix ?? '',
}));

const grammar: GrammarPoint[] = [
  { point: 'Their / there', explanation: '"Their" shows possession; "there" is a place.', example: at(5), kind: 'mistake', yours: LINES[5].text },
  { point: 'Articles with general nouns', explanation: 'No "the" when you mean society in general.', example: at(8), kind: 'mistake', yours: LINES[8].text },
  { point: 'Subject–verb agreement', explanation: '"This" is singular, so the verb needs -s.', example: at(10), kind: 'mistake', yours: LINES[10].text },
];

// Each "english" line says what the phrase means and what the student wrote
// instead ("instead of ..."), which is how the report pairs the two.
const vocabulary: VocabItem[] = [
  { word: 'widely debated issue', uzbek: 'keng muhokama qilinadigan masala', english: 'a topic many people discuss, with different views; instead of "a hot topic"', exampleFromEssay: LINES[0].text },
  { word: 'cover the full cost of tuition', uzbek: 'o‘qish to‘lovini to‘liq qoplamoq', english: 'to pay all of it; instead of "pay all the money for their university"', exampleFromEssay: LINES[1].text },
  { word: 'the state should fund it', uzbek: 'davlat moliyalashtirishi kerak', english: 'the government pays for it; instead of "the government must cover it"', exampleFromEssay: LINES[1].text },
  { word: 'leads to higher earnings', uzbek: 'yuqoriroq daromadga olib keladi', english: 'to earn more money; instead of "gives a better salary"', exampleFromEssay: LINES[4].text },
  { word: 'show little interest in their grades', uzbek: 'baholariga kam qiziqish bildirmoq', english: 'to care less about results; instead of "do not care about their marks"', exampleFromEssay: LINES[6].text },
  { word: 'recovers its investment', uzbek: 'sarmoyasini qaytarib oladi', english: 'to get back what was spent; instead of "gets the money back"', exampleFromEssay: LINES[11].text },
  { word: 'most of the cost', uzbek: 'xarajatning katta qismi', english: 'a large share; instead of "a big part of the cost"', exampleFromEssay: LINES[14].text },
  { word: 'remains accessible', uzbek: 'hamma uchun ochiq bo‘lib qoladi', english: 'easy for everyone to reach; instead of "education stays open"', exampleFromEssay: LINES[14].text },
];

const topicCollocations: TopicCollocation[] = [
  { collocation: 'bear the cost', uzbek: 'xarajatni o‘z zimmasiga olmoq', english: 'to pay for something', example: 'Students should not have to bear the full cost of their education.' },
  { collocation: 'public funding', uzbek: 'davlat mablag‘i', english: 'money from the government', example: 'Public funding makes university accessible to all.' },
  { collocation: 'a skilled workforce', uzbek: 'malakali ishchi kuchi', english: 'workers with training and abilities', example: 'A country needs a skilled workforce to grow.' },
  { collocation: 'equal opportunities', uzbek: 'teng imkoniyatlar', english: 'the same chances for everyone', example: 'Free education gives young people equal opportunities.' },
];

const CRITERIA = {
  taskAchievement: { good: 'You discuss both views and state a clear position.', next: 'Support your own opinion with a full paragraph, a reason and an example.' },
  coherenceCohesion: { good: 'Clear paragraphs and good linking words.', next: 'Make every supporting point link back to the paragraph’s main idea.' },
  lexicalResource: { good: 'Vocabulary is clear and mostly accurate.', next: 'Avoid repeating "pay" and "money"; use precise topic words.' },
  grammaticalRangeAccuracy: { good: 'You use a mix of simple and complex sentences.', next: 'Fix agreement and article errors so most sentences are error-free.' },
};

const PRIORITY_FIXES = [
  'Develop your own opinion (shared cost) with a reason and an example in a body paragraph.',
  'Replace repeated "pay" and "money" with precise words like "tuition fees" and "fund".',
  'Check subject–verb agreement, e.g. "This makes society more equal".',
];

const words = countWords;

/** The sample report the /sample-report page shows. */
export const SAMPLE_FEEDBACK: EnhancedFeedbackResult = {
  taskType: 'Task 2',
  topic: SAMPLE_QUESTION,
  wordCount: words(SAMPLE_ESSAY),
  scores: {
    taskAchievement: 6.5,
    coherenceCohesion: 6.5,
    lexicalResource: 6,
    grammaticalRangeAccuracy: 6,
    overall: 6.5,
  },
  feedback: {
    taskAchievement: { strengths: [CRITERIA.taskAchievement.good], issues: [CRITERIA.taskAchievement.next] },
    coherenceCohesion: { strengths: [CRITERIA.coherenceCohesion.good], issues: [CRITERIA.coherenceCohesion.next] },
    lexicalResource: { strengths: [CRITERIA.lexicalResource.good], issues: [CRITERIA.lexicalResource.next] },
    grammaticalRangeAccuracy: { strengths: [CRITERIA.grammaticalRangeAccuracy.good], issues: [CRITERIA.grammaticalRangeAccuracy.next] },
  },
  priorityFixes: PRIORITY_FIXES,
  readability: {
    summary: 'Mostly easy to follow. Two sentences are long and carry two ideas.',
    tips: [
      { problem: 'Wordy: "a degree gives a person" is longer than it needs to be.', original: LINES[4].text, clearer: at(4) },
      { problem: 'One long sentence carries two ideas.', original: LINES[14].text, clearer: at(14) },
    ],
  },
  bandGapAnalysis: 'You discuss both views and state a clear position, so Task Response is solid. To reach Band 7, support your own opinion with a full paragraph, use more precise words instead of "pay" and "money", and fix the grammar errors.',
  sampleResponse: MODEL_ESSAY.join('\n\n'),
  sentenceAnalysis,
  vocabulary,
  topicCollocations,
  grammar,
  limited: false,
  basis: 'fresh',
};
