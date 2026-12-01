/**
 * Moves the Vocabulary topics to the admin data model
 * (api/_lib/vocab/model.ts): one topic document plus vocab_words, vocab_abc,
 * vocab_stories and vocab_exam under it.
 *
 *  - Topics in `vocab_topics` still in the old one-document format are
 *    converted in place: the new subcollections are written and the old
 *    arrays (words, abc, stories, exam, hidden, image) removed.
 *  - Topics already on the new format (schema 2) are left alone, so running
 *    it twice changes nothing.
 *  - When `vocab_topics` is empty, the starter topics (api/_lib/vocab/starter.ts)
 *    are written, so the admin has something to start from.
 *
 * Everything it writes is a draft. It only reads unless given --write:
 *
 *   npx tsx --env-file=.env scripts/migrate-vocab.ts            # shows what it would do
 *   npx tsx --env-file=.env scripts/migrate-vocab.ts --write    # writes to the LIVE Firestore
 */

import { FieldValue } from 'firebase-admin/firestore';
import { initFirebase } from '../api/_lib/shared.js';
import { db } from '../api/_lib/db.js';
import { STARTER_TOPICS } from '../api/_lib/vocab/starter.js';
import { migrateTopic, type MigratedTopic } from '../api/_lib/vocab/migrate.js';
import { VOCAB_ABC, VOCAB_EXAM, VOCAB_SCHEMA, VOCAB_STORIES, VOCAB_TOPICS, VOCAB_WORDS } from '../api/_lib/vocab/model.js';

const write = process.argv.includes('--write');

async function save(m: MigratedTopic, fromOld: boolean) {
  const topicRef = db().collection(VOCAB_TOPICS).doc(m.id);
  // A topic with a few dozen entries fits one batch (500 writes).
  const batch = db().batch();
  batch.set(topicRef, {
    ...m.topic,
    updated_at: FieldValue.serverTimestamp(),
    ...(fromOld
      ? { words: FieldValue.delete(), abc: FieldValue.delete(), stories: FieldValue.delete(), exam: FieldValue.delete(), hidden: FieldValue.delete(), image: FieldValue.delete() }
      : {}),
  }, { merge: true });
  for (const { id, ...w } of m.words) batch.set(topicRef.collection(VOCAB_WORDS).doc(id), w);
  for (const q of m.abc) batch.set(topicRef.collection(VOCAB_ABC).doc(), q);
  for (const s of m.stories) batch.set(topicRef.collection(VOCAB_STORIES).doc(), s);
  for (const e of m.exam) batch.set(topicRef.collection(VOCAB_EXAM).doc(), e);
  await batch.commit();
}

async function main() {
  initFirebase();
  const newId = () => db().collection('_').doc().id;
  const snap = await db().collection(VOCAB_TOPICS).get();

  const todo: { m: MigratedTopic; fromOld: boolean }[] = [];
  if (snap.empty) {
    console.log('vocab_topics is empty: the starter topics will be written.');
    for (const t of STARTER_TOPICS) todo.push({ m: migrateTopic(t.id, t as unknown as Record<string, unknown>, newId), fromOld: false });
  } else {
    for (const doc of snap.docs) {
      if (doc.get('schema') === VOCAB_SCHEMA) {
        console.log(`  skip     ${doc.id} (already on the new format)`);
        continue;
      }
      todo.push({ m: migrateTopic(doc.id, doc.data(), newId), fromOld: true });
    }
  }

  for (const { m } of todo) {
    const c = m.topic.counts;
    console.log(`  ${write ? 'write' : 'would write'}  ${m.id}: ${c.words} words, ${c.abc} ABC, ${c.stories} stories, ${c.exam} exam (draft)`);
    for (const n of m.notes) console.log(`      ! ${n}`);
  }

  if (!write) {
    console.log(`\nNothing written. Run again with --write to write ${todo.length} topic(s) to Firestore.`);
    return;
  }
  for (const { m, fromOld } of todo) await save(m, fromOld);
  console.log(`\nDone: ${todo.length} topic(s) written.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
