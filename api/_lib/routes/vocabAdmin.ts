import type { VercelRequest, VercelResponse } from '@vercel/node';
import { initFirebase, isAdminToken, readStaffToken } from '../shared.js';
import { db } from '../db.js';
import { TOPIC_ID } from '../vocab/model.js';
import { VocabError, asRaw } from '../vocab/parse.js';
import {
  createItem, createTopic, deleteItem, deleteTopic, getTopic, isItemKind, listTopics, reorderItems, reorderTopics, updateItem, updateTopic,
} from '../vocab/admin.js';

/**
 * POST /api/vocab-admin: Admin -> Vocabulary (src/pages/writing/admin/vocabulary/).
 * Admins only (staff sign-in token with the admin role).
 *
 * Topics
 *   { action: 'topics.list' }                          -> { topics, totals, legacy }
 *   { action: 'topic.get', topicId }                   -> { topic, words, abc, stories, exam }
 *   { action: 'topic.create', topic }                  -> { topic }   always a draft; id = slug
 *   { action: 'topic.update', topicId, topic }         -> { topic }   only the fields sent
 *   { action: 'topic.delete', topicId }                -> { ok }      with everything in it
 *   { action: 'topics.reorder', ids }                  -> { ok }      order = place in `ids`
 *
 * Words, ABC questions, stories, exam questions: kind = words | abc | stories | exam
 *   { action: 'item.create', topicId, kind, item }     -> { item }
 *   { action: 'item.update', topicId, kind, id, item } -> { item }    replaces the item
 *   { action: 'item.delete', topicId, kind, id }       -> { ok }
 *   { action: 'items.reorder', topicId, kind, ids }    -> { ok }
 *
 * Field names are those of api/_lib/vocab/model.ts. Errors are
 * { error } with 400 (bad field, named in the message), 401/403, 404 or 409.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try { initFirebase(); } catch (e) {
    console.error('vocab-admin: Firebase init failed:', e);
    return res.status(500).json({ error: 'The server could not start. Please try again shortly.' });
  }
  const staff = await readStaffToken(req);
  if (!staff) return res.status(401).json({ error: 'Please sign in to the admin panel again.' });
  if (!isAdminToken(staff)) return res.status(403).json({ error: 'Only admins can edit Vocabulary.' });

  const body = asRaw(req.body);
  const fs = db();
  try {
    const action = body.action;
    if (action === 'topics.list') return res.status(200).json(await listTopics(fs));
    if (action === 'topics.reorder') {
      await reorderTopics(fs, body.ids);
      return res.status(200).json({ ok: true });
    }
    if (action === 'topic.create') return res.status(200).json({ topic: await createTopic(fs, body.topic) });

    const topicId = typeof body.topicId === 'string' ? body.topicId : '';
    if (!TOPIC_ID.test(topicId)) throw new VocabError(400, 'topicId is missing.');

    if (action === 'topic.get') return res.status(200).json(await getTopic(fs, topicId));
    if (action === 'topic.update') return res.status(200).json({ topic: await updateTopic(fs, topicId, body.topic) });
    if (action === 'topic.delete') {
      await deleteTopic(fs, topicId);
      return res.status(200).json({ ok: true });
    }

    const kind = body.kind;
    if (!isItemKind(kind)) throw new VocabError(400, 'kind must be words, abc, stories or exam.');
    if (action === 'item.create') return res.status(200).json({ item: await createItem(fs, topicId, kind, body.item) });
    if (action === 'item.update') return res.status(200).json({ item: await updateItem(fs, topicId, kind, body.id, body.item) });
    if (action === 'item.delete') {
      await deleteItem(fs, topicId, kind, body.id);
      return res.status(200).json({ ok: true });
    }
    if (action === 'items.reorder') {
      await reorderItems(fs, topicId, kind, body.ids);
      return res.status(200).json({ ok: true });
    }
    throw new VocabError(400, 'Unknown action.');
  } catch (e) {
    if (e instanceof VocabError) return res.status(e.status).json({ error: e.message });
    console.error('vocab-admin: request failed:', e);
    return res.status(500).json({ error: 'Something went wrong. Nothing was saved; please try again.' });
  }
}
