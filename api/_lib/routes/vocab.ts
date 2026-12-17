import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getUid, initFirebase } from '../shared.js';
import { TOPIC_ID } from '../vocab/model.js';
import { RATINGS, rateWord, type Rating, type Who } from '../vocab/progress.js';
import { markExamOpened, setLearned, vocabTopic } from '../vocab/store.js';
import { reviewState, webHome } from '../vocab/web.js';
import { wordKey } from '../vocab/types.js';

/**
 * POST /api/vocab: the Vocabulary pages of the website (src/pages/vocabulary/). The student
 * signs in with their ID token. The Telegram Mini App has its own address (api/tg-app) and
 * shares the topic reading and progress code under api/_lib/vocab/.
 *
 *   { action: 'home' }                                  -> topics, goal, week, streak, due
 *   { action: 'topic', topic }                          -> { topic }   with the student's learned words
 *   { action: 'learn', topic, word, learned }           -> { learned }  the topic's learned words
 *   { action: 'exam-opened', topic, exam }              -> { ok }
 *   { action: 'review-list' }                           -> Smart Review's queue and "Coming up"
 *   { action: 'review-rate', topic, word, rating }      -> { due }   rating: forgot | almost | knew
 *
 * Errors are { error } with 400, 401, 404 or 500.
 */

class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function topicId(v: unknown): string {
  const id = text(v, 60);
  if (!TOPIC_ID.test(id)) throw new ApiError(400, 'Topic is missing.');
  return id;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try { initFirebase(); } catch (e) {
    console.error('vocab: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }
  // A student's own progress: never kept by a shared cache.
  res.setHeader('Cache-Control', 'private, no-store');
  let uid: string;
  try { uid = await getUid(req); } catch {
    return res.status(401).json({ error: 'Please sign in again.' });
  }
  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? (req.body as Record<string, unknown>) : {};
  const who: Who = { uid, bot: null };
  try {
    switch (body.action) {
      case 'home':
        return res.status(200).json(await webHome(uid));
      case 'topic': {
        const topic = await vocabTopic(who, topicId(body.topic));
        if (!topic) throw new ApiError(404, 'This topic is no longer here. Go back and pick another.');
        return res.status(200).json({ topic });
      }
      case 'learn': {
        if (typeof body.learned !== 'boolean') throw new ApiError(400, 'Say whether the word is learned.');
        const word = text(body.word, 60);
        if (!word) throw new ApiError(400, 'Word is missing.');
        const learned = await setLearned(who, topicId(body.topic), word, body.learned);
        if (!learned) throw new ApiError(404, 'This word is no longer in the topic. Please reload.');
        return res.status(200).json({ learned });
      }
      case 'exam-opened': {
        const ok = await markExamOpened(who, topicId(body.topic), text(body.exam, 128));
        if (!ok) throw new ApiError(404, 'This question is no longer in the topic.');
        return res.status(200).json({ ok: true });
      }
      case 'review-list':
        return res.status(200).json(await reviewState(uid));
      case 'review-rate': {
        const rating = body.rating as Rating;
        if (!RATINGS.includes(rating)) throw new ApiError(400, 'Rating must be forgot, almost or knew.');
        const word = text(body.word, 60);
        const due = await rateWord(uid, topicId(body.topic), wordKey(word), rating);
        if (!due) throw new ApiError(404, 'This word is no longer in your review.');
        return res.status(200).json({ due });
      }
      default:
        throw new ApiError(400, 'Unknown action.');
    }
  } catch (e) {
    if (e instanceof ApiError) return res.status(e.status).json({ error: e.message });
    console.error('vocab: failed:', e);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
}
