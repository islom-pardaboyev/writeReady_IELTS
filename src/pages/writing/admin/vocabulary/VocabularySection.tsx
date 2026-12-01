import { useRef } from "react";
import { useLocation, useParams } from "react-router";
import { TopicList } from "./TopicList";
import { TopicEditor } from "./TopicEditor";

/**
 * Admin -> Vocabulary: the topics, words and exercises of the Telegram Mini
 * App's Vocabulary (data model: api/_lib/vocab/model.ts, saved through
 * /api/vocab-admin). /admin/vocabulary is the list; /admin/vocabulary/<id>
 * is one topic's editor. Built from the design handoff "WriteReady Admin —
 * Vocabulary Section".
 */
export function VocabularySection() {
  const { topicId } = useParams();
  const { pathname } = useLocation();
  // The panel keeps an opened section mounted (hidden) while another one is
  // shown. While the address is another section's, keep the editor that was
  // open, so unsaved changes are still there on the way back.
  const shown = useRef<string | undefined>(topicId);
  if (pathname.startsWith("/admin/vocabulary")) shown.current = topicId;
  const id = shown.current;
  // A new key per topic: the editor starts clean when another topic opens.
  return id ? <TopicEditor key={id} topicId={id} /> : <TopicList />;
}
