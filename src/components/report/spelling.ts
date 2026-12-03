import { useCallback, useState } from 'react';

export interface LTMatch {
  message: string;
  offset: number;
  length: number;
  replacements: { value: string }[];
  context?: { text: string; offset: number; length: number };
  rule: { id?: string; issueType: string; category: { id?: string; name: string } };
}

type Lang = 'en-GB' | 'en-US';

const isSpelling = (m: LTMatch) =>
  m.rule.issueType === 'misspelling' || m.rule.category?.id === 'TYPOS' || m.rule.category?.id === 'CONFUSED_WORDS';

export interface SpellingState {
  status: 'idle' | 'loading' | 'done' | 'error';
  matches: LTMatch[];
  lang: Lang;
}

export function useSpelling(essay: string) {
  const [state, setState] = useState<SpellingState>({ status: 'idle', matches: [], lang: 'en-GB' });
  const run = useCallback(async (lang: Lang) => {
    if (!essay.trim()) {
      setState({ status: 'done', matches: [], lang });
      return;
    }
    setState((s) => ({ ...s, status: 'loading', lang }));
    try {
      const params = new URLSearchParams({ text: essay, language: lang, disabledRules: 'WHITESPACE_RULE' });
      const res = await fetch('https://api.languagetool.org/v2/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { matches: LTMatch[] };
      setState({ status: 'done', matches: (data.matches ?? []).filter(isSpelling), lang });
    } catch {
      setState((s) => ({ ...s, status: 'error', lang }));
    }
  }, [essay]);
  return { ...state, run };
}
