import { createContext, useContext } from "react";
import { adminAuth } from "@/firebase/adminConfig";
import type { Article } from "@shared/vocab/article";
import type { AbcQuestion, ExamQuestion, Story, Topic, TopicCounts, Word } from "@shared/vocab/model";

/**
 * Admin -> Vocabulary talks to POST /api/vocab-admin (api/_lib/routes/vocabAdmin.ts)
 * through this. It is handed down through a context, so a preview can give the
 * pages made-up data instead of the live database.
 */

export type ItemKind = "words" | "abc" | "stories" | "exam";

export interface ItemOf {
  words: Word;
  abc: AbcQuestion;
  stories: Story;
  exam: ExamQuestion;
}

/** What is sent for an item: everything but its id. */
export type ItemInput<K extends ItemKind> = Omit<ItemOf[K], "id">;

export interface TopicList {
  topics: Topic[];
  totals: TopicCounts & { topics: number };
  legacy: string[];
}

export interface TopicFull {
  topic: Topic;
  words: Word[];
  abc: AbcQuestion[];
  stories: Story[];
  exam: ExamQuestion[];
  /** Null while the topic has no article. */
  article: Article | null;
}

export type TopicInput = Partial<Pick<Topic, "name" | "description" | "level" | "order" | "cover_image_url" | "tint" | "status">>;

export interface VocabApi {
  listTopics(): Promise<TopicList>;
  getTopic(topicId: string): Promise<TopicFull>;
  createTopic(topic: TopicInput & { name: string; slug?: string }): Promise<Topic>;
  updateTopic(topicId: string, topic: TopicInput): Promise<Topic>;
  deleteTopic(topicId: string): Promise<void>;
  reorderTopics(ids: string[]): Promise<void>;
  createItem<K extends ItemKind>(topicId: string, kind: K, item: ItemInput<K>): Promise<ItemOf[K]>;
  updateItem<K extends ItemKind>(topicId: string, kind: K, id: string, item: ItemInput<K>): Promise<ItemOf[K]>;
  deleteItem(topicId: string, kind: ItemKind, id: string): Promise<void>;
  reorderItems(topicId: string, kind: ItemKind, ids: string[]): Promise<void>;
  /** The AI writes the article from the topic's words and it is stored, replacing any current one. Paid. */
  generateArticle(topicId: string): Promise<{ article: Article; notes: string[]; cost: number }>;
  saveArticle(topicId: string, article: Article): Promise<{ article: Article; notes: string[] }>;
  deleteArticle(topicId: string): Promise<void>;
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const idToken = await adminAuth.currentUser?.getIdToken();
  if (!idToken) throw new Error("Please sign in to the admin panel again.");
  const res = await fetch("/api/vocab-admin", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `The server answered ${res.status}. Please try again.`);
  return data;
}

export const liveVocabApi: VocabApi = {
  listTopics: () => call<TopicList>({ action: "topics.list" }),
  getTopic: (topicId) => call<TopicFull>({ action: "topic.get", topicId }),
  createTopic: async (topic) => (await call<{ topic: Topic }>({ action: "topic.create", topic })).topic,
  updateTopic: async (topicId, topic) => (await call<{ topic: Topic }>({ action: "topic.update", topicId, topic })).topic,
  deleteTopic: async (topicId) => { await call({ action: "topic.delete", topicId }); },
  reorderTopics: async (ids) => { await call({ action: "topics.reorder", ids }); },
  createItem: async (topicId, kind, item) => (await call<{ item: never }>({ action: "item.create", topicId, kind, item })).item,
  updateItem: async (topicId, kind, id, item) => (await call<{ item: never }>({ action: "item.update", topicId, kind, id, item })).item,
  deleteItem: async (topicId, kind, id) => { await call({ action: "item.delete", topicId, kind, id }); },
  reorderItems: async (topicId, kind, ids) => { await call({ action: "items.reorder", topicId, kind, ids }); },
  generateArticle: (topicId) => call({ action: "article.generate", topicId }),
  saveArticle: (topicId, article) => call({ action: "article.save", topicId, article }),
  deleteArticle: async (topicId) => { await call({ action: "article.delete", topicId }); },
};

export const VocabApiContext = createContext<VocabApi>(liveVocabApi);
export const useVocabApi = () => useContext(VocabApiContext);
