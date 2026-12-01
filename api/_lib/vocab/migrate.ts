import {
  LEVELS, PARTS_OF_SPEECH, VOCAB_SCHEMA,
  type AbcQuestionDoc, type ExamQuestionDoc, type PartOfSpeech, type StoryDoc, type TopicDoc, type WordDoc,
} from './model.js';

/**
 * Turns a topic in the old one-document format (api/_lib/vocab/types.ts:
 * words, abc, stories and exam as arrays on the topic) into the admin data
 * model (./model.ts). Pure, so the script can show what it would write
 * before writing anything. Run by scripts/migrate-vocab.ts.
 *
 * Everything comes out as a draft: the admin checks it and publishes it.
 */

type Raw = Record<string, unknown>;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.map((x) => (x ?? {}) as Raw) : []);

/** "noun · plural" -> "noun", "adv" -> "adverb"; anything unknown becomes "phrase" and is reported. */
function partOfSpeech(v: unknown): { pos: PartOfSpeech; guessed: boolean } {
  const s = str(v).toLowerCase();
  const head = s.split(/[\s·,/]+/)[0] ?? '';
  if ((PARTS_OF_SPEECH as readonly string[]).includes(head)) return { pos: head as PartOfSpeech, guessed: false };
  if (head === 'adv') return { pos: 'adverb', guessed: false };
  if (head === 'adjective') return { pos: 'adj', guessed: false };
  return { pos: 'phrase', guessed: true };
}

/** The old example marks the word with [brackets]; the new one with *asterisks*. */
const example = (v: unknown) => str(v).replace(/\[([^\]]+)\]/g, '*$1*');

/** The word an ABC answer is a form of: "depleted" -> "deplete". */
function wordFor(answer: string, words: { id: string; word: string }[]): string | null {
  const a = answer.toLowerCase();
  const hit = words.find((w) => {
    const base = w.word.toLowerCase();
    return a === base || a.startsWith(base.replace(/e$/, ''));
  });
  return hit?.id ?? null;
}

export interface MigratedTopic {
  id: string;
  topic: Omit<TopicDoc, 'updated_at'>;
  words: (WordDoc & { id: string })[];
  abc: AbcQuestionDoc[];
  stories: StoryDoc[];
  exam: ExamQuestionDoc[];
  /** Things the admin has to look at; nothing is dropped silently. */
  notes: string[];
}

/** `newId` gives each word a document id up front, so ABC questions can point at it. */
export function migrateTopic(id: string, d: Raw, newId: () => string): MigratedTopic {
  const notes: string[] = [];

  const words = list(d.words).map((w, i) => {
    const { pos, guessed } = partOfSpeech(w.pos);
    if (guessed) notes.push(`word "${str(w.word)}": part of speech "${str(w.pos)}" set to "phrase"`);
    const warning = str(w.warning);
    return {
      id: newId(),
      word: str(w.word),
      part_of_speech: pos,
      meaning: str(w.meaning),
      example: example(w.example),
      warning: warning || null,
      order: i + 1,
    };
  });

  const abc = list(d.abc).map((q, i): AbcQuestionDoc => {
    const opts = Array.isArray(q.options) ? q.options.map(str) : [];
    const answer = Number(q.answer);
    if (opts.length !== 3) notes.push(`ABC ${i + 1}: had ${opts.length} options, needs exactly 3`);
    const options: [string, string, string] = [opts[0] ?? '', opts[1] ?? '', opts[2] ?? ''];
    const correct = answer === 0 || answer === 1 || answer === 2 ? answer : 0;
    if (correct !== answer) notes.push(`ABC ${i + 1}: the right answer was option ${answer + 1}, set to option 1`);
    return {
      word_id: wordFor(options[correct], words),
      sentence: str(q.sentence),
      options,
      correct_index: correct,
      explanation: str(q.explain),
      order: i + 1,
    };
  });

  const stories = list(d.stories).map((s, i): StoryDoc => {
    let n = 0;
    // Old blanks are "{}" in order; new ones are numbered.
    const text = str(s.text).replace(/\{\}/g, () => `{${++n}}`);
    const blanks = list(s.blanks).map((b, j) => {
      const opts = Array.isArray(b.options) ? b.options.map(str).filter(Boolean) : [];
      const answer = Number(b.answer);
      return {
        index: j + 1,
        correct_answer: opts[answer] ?? '',
        wrong_options: opts.filter((_, k) => k !== answer),
      };
    });
    if (blanks.length !== n) notes.push(`story ${i + 1}: ${n} blanks in the text but ${blanks.length} answers`);
    return { title: str(s.title), text, blanks, order: i + 1 };
  });

  const exam = list(d.exam).map((e, i): ExamQuestionDoc => {
    const task1 = Number(e.task) === 1;
    if (str(e.questionId)) notes.push(`exam ${i + 1}: was question bank ${str(e.questionId)}; the prompt text is kept, the link is not`);
    return {
      task_type: task1 ? 'task1' : 'task2',
      prompt: str(e.text),
      mock_enabled: true,
      time_limit_min: task1 ? 20 : 40,
      practice_enabled: true,
      hint: null,
      target_words: [],
      order: i + 1,
    };
  });

  const image = str(d.image);
  const tint = str(d.tint);
  return {
    id,
    topic: {
      name: str(d.name) || id,
      slug: id,
      description: str(d.description),
      level: (LEVELS as readonly string[]).includes(str(d.level)) ? (str(d.level) as TopicDoc['level']) : 'B2–C1',
      order: Number.isFinite(Number(d.order)) ? Number(d.order) : 999,
      cover_image_url: /^https:\/\//.test(image) ? image : null,
      tint: /^#[0-9a-fA-F]{6}$/.test(tint) ? tint : '#E3E5EC',
      status: 'draft',
      counts: { words: words.length, abc: abc.length, stories: stories.length, exam: exam.length },
      schema: VOCAB_SCHEMA,
    },
    words,
    abc,
    stories,
    exam,
    notes,
  };
}
