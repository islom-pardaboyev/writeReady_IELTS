// The IELTS assistant's conversation, kept for this tab's session so it
// survives moving between pages (each page mounts its own assistant). It lives
// in sessionStorage, so closing the tab ends it, and sign-out clears it so the
// next person on this computer never sees it.

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

const KEY = 'writeready.assistant.v1';
const MAX_MESSAGES = 30;

const isMessage = (m: unknown): m is AssistantMessage =>
  !!m &&
  typeof m === 'object' &&
  ((m as AssistantMessage).role === 'user' || (m as AssistantMessage).role === 'assistant') &&
  typeof (m as AssistantMessage).content === 'string';

export function readAssistantHistory(): AssistantMessage[] {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter(isMessage).slice(-MAX_MESSAGES) : [];
  } catch {
    return [];
  }
}

export function saveAssistantHistory(messages: AssistantMessage[]): void {
  try {
    if (messages.length === 0) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify(messages.slice(-MAX_MESSAGES)));
  } catch {
    /* storage blocked or full: the conversation just does not follow the student */
  }
}

export function clearAssistantHistory(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing saved */
  }
}
