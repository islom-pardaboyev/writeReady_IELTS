import { useEffect, useState } from 'react';

/**
 * Finds browser extensions that write or rewrite the student's essay
 * (Grammarly, QuillBot, Wordtune and the like), so a writing mode can ask the
 * student to turn them off first. A website cannot list the browser's
 * extensions; it can only see what an extension adds to the page.
 *
 * Two kinds of sign:
 *
 * - Traces (findAssistants): elements named after the tool that sit on the
 *   page. They show the tool was loaded on this page, but not that it is on
 *   now: a tool switched off from its menu or from the browser's extensions
 *   page leaves them behind until the page is reloaded.
 *
 * - The live test (probeAssistants): a tool that is on attaches itself to a
 *   text box the moment it gets focus (Grammarly adds a <grammarly-extension>
 *   next to it). So, only when there are traces, a see-through text box is put
 *   on the page for about a second and focused. If a tool's element appears or
 *   the tool marks the box, the tool is on. If nothing happens, the traces are
 *   leftovers: they are set aside and stop counting, and anything the tool adds
 *   later (when it is turned back on) counts again.
 *
 * A tool is named only by its own name (PREFIXES), so password managers,
 * translators and dark-mode extensions never match. The console helpers
 * writeready.extensions() and writeready.probe() show what this sees, so a tool
 * that slips through can be added from a real page.
 */

/** Tag-name starts of the elements each tool adds to the page. */
const PREFIXES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^grammarly(-|$)/, 'Grammarly'],
  [/^quillbot/, 'QuillBot'],
  [/^wordtune/, 'Wordtune'],
  [/^sider(-|$)/, 'Sider'],
  [/^monica(-|$)/, 'Monica'],
  [/^merlin(-|$)/, 'Merlin'],
  [/^jasper(-|$)/, 'Jasper'],
  [/^compose-?ai/, 'Compose AI'],
  [/^lt-(toolbar|highlighter|div)/, 'LanguageTool'],
  [/^prowritingaid/, 'ProWritingAid'],
  [/^ginger(-|$)/, 'Ginger'],
  [/^writefull/, 'Writefull'],
  [/^sapling(-|$)/, 'Sapling'],
  [/^paperpal/, 'Paperpal'],
  [/^wordvice/, 'Wordvice'],
  [/^rytr/, 'Rytr'],
  [/^harpa/, 'HARPA AI'],
];

/** Grammarly puts these next to the text box as well as at the page's root. */
const GRAMMARLY_ANYWHERE = 'grammarly-extension, grammarly-desktop-integration, grammarly-popups, grammarly-card';

/** Attributes a writing tool sets on a text box it has taken over. */
const TOOL_ATTRIBUTE = /gramm|quillbot|wordtune|languagetool|^data-lt-|prowritingaid|ginger/i;

function nameFor(tag: string): string | null {
  const t = tag.toLowerCase();
  for (const [re, name] of PREFIXES) if (re.test(t)) return name;
  return null;
}

/** The elements an extension adds sit at the root of the page. */
function rootElements(doc: Document): Element[] {
  return [...Array.from(doc.documentElement.children), ...(doc.body ? Array.from(doc.body.children) : [])];
}

/** Elements the live test found to be leftovers of a tool that is off. */
const leftovers = new WeakSet<Element>();

/**
 * The tools seen on this page since it loaded. A tool turned back on after its
 * leftovers were set aside adds nothing until a text box gets focus, so once a
 * tool has been seen, opening a mode always runs the live test.
 */
let seen: string[] = [];

/** Tools with traces on the page now (leftovers set aside). May be stale: see probeAssistants. */
export function findAssistants(doc: Document = document): string[] {
  const found = new Set<string>();
  for (const el of rootElements(doc)) {
    if (leftovers.has(el)) continue;
    const name = nameFor(el.tagName);
    if (name) found.add(name);
  }
  for (const el of Array.from(doc.querySelectorAll(GRAMMARLY_ANYWHERE))) {
    if (!leftovers.has(el)) found.add('Grammarly');
  }
  const names = [...found];
  if (names.length > 0) seen = names;
  return names;
}

function setAsideTraces(doc: Document = document): void {
  for (const el of rootElements(doc)) if (nameFor(el.tagName)) leftovers.add(el);
  doc.querySelectorAll(GRAMMARLY_ANYWHERE).forEach((el) => leftovers.add(el));
}

/** Tools named by an element that was just added to the page, or by anything inside it. */
function namesIn(el: Element, into: Set<string>): void {
  const name = nameFor(el.tagName);
  if (name) into.add(name);
  if (el.querySelector(GRAMMARLY_ANYWHERE)) into.add('Grammarly');
}

/** Dashed tags at the page's root that no listed tool explains (the page's own are not there). */
export function unknownInjected(doc: Document = document): string[] {
  const own = new Set(['vercel-live-feedback']);
  return rootElements(doc)
    .map((el) => el.tagName.toLowerCase())
    .filter((t) => t.includes('-') && !own.has(t) && !nameFor(t));
}

/** How long the live test waits for a tool to attach to its text box. */
const PROBE_MS = 1000;

/**
 * Where the live test puts its text box. An open dialog traps focus inside
 * itself, so the alert card registers itself here while it is up.
 */
let probeHost: HTMLElement | null = null;
export function setProbeHost(el: HTMLElement | null): void {
  probeHost = el;
}

let running: Promise<string[]> | null = null;

/**
 * The live test: which tools are on right now. Resolves at once with [] when
 * there are no traces. Otherwise focuses a see-through text box for up to a
 * second and names the tools that attach to it; when none does, the traces are
 * leftovers and are set aside. Calls made while a test runs share it.
 */
export function probeAssistants(): Promise<string[]> {
  if (running) return running;
  running = runProbe().finally(() => {
    running = null;
  });
  return running;
}

function runProbe(): Promise<string[]> {
  const found = findAssistants();
  if (found.length === 0 && seen.length === 0) return Promise.resolve([]);
  // With no traces left the tool, if on again, is named as it was last seen.
  const traces = found.length > 0 ? found : seen;
  // Without the window's focus the browser sends no focus events, so a tool
  // that is on would not attach and the test would wrongly say "off". Count the
  // traces as on until the window has focus again (the watchers test again then).
  if (!document.hasFocus()) return Promise.resolve(traces);

  const host = probeHost?.isConnected ? probeHost : document.body;
  const field = document.createElement('textarea');
  field.setAttribute('data-wr-probe', '');
  field.setAttribute('aria-hidden', 'true');
  field.tabIndex = -1;
  field.value = 'This text checks whether a writing tool is on.';
  // Big enough and in view, so a tool treats it as a real text box; see-through and not clickable.
  Object.assign(field.style, {
    position: host === document.body ? 'fixed' : 'absolute',
    left: '0',
    top: '0',
    width: '320px',
    height: '120px',
    opacity: '0.01',
    pointerEvents: 'none',
    resize: 'none',
    border: '0',
    margin: '0',
    padding: '8px',
  });

  const live = new Set<string>();
  const added = new MutationObserver((records) => {
    for (const r of records) r.addedNodes.forEach((n) => n instanceof Element && n !== field && namesIn(n, live));
  });
  const marked = new MutationObserver((records) => {
    if (records.some((r) => r.attributeName && TOOL_ATTRIBUTE.test(r.attributeName))) traces.forEach((n) => live.add(n));
  });

  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  added.observe(document.documentElement, { childList: true, subtree: true });
  marked.observe(field, { attributes: true });
  host.appendChild(field);
  field.focus({ preventScroll: true });
  field.setSelectionRange(field.value.length, field.value.length);

  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      if (live.size === 0 && Date.now() - started < PROBE_MS) {
        window.setTimeout(tick, 50);
        return;
      }
      added.disconnect();
      marked.disconnect();
      field.remove();
      if (before?.isConnected && document.activeElement !== before) before.focus({ preventScroll: true });
      if (live.size > 0) {
        resolve([...live]);
        return;
      }
      setAsideTraces();
      resolve([]);
    };
    window.setTimeout(tick, 50);
  });
}

/** A page that opens one of the writing modes (mock, practice, quick, relax and the report versions). */
const WRITING_PATH = /^\/writing\/(mock|practice|quick|relax|report-quick|report-mock)\/?$/;

export function isWritingPath(pathname: string): boolean {
  return WRITING_PATH.test(pathname);
}

export const WRITING_ENTRY_BLOCKED = 'writeready:writing-entry-blocked';

/**
 * Called before anything opens a writing mode. With no traces on the page and
 * no tool seen since it loaded it returns false and the caller goes on.
 * Otherwise it returns true, so the
 * caller must not navigate, and hands the address to AssistantEntryGuard,
 * which runs the live test: the mode opens if the tool is off, and the alert
 * shows if it is on.
 */
export function blockWritingEntry(to: string): boolean {
  let url: URL;
  try {
    url = new URL(to, window.location.origin);
  } catch {
    return false;
  }
  if (url.origin !== window.location.origin || !isWritingPath(url.pathname)) return false;
  if (findAssistants().length === 0 && seen.length === 0) return false;
  window.dispatchEvent(new CustomEvent(WRITING_ENTRY_BLOCKED, { detail: { to: url.pathname + url.search + url.hash } }));
  return true;
}

const RECHECK_MS = 1000;
const PROBE_EVERY_MS = 3000;
const RECHECK_EVENT = 'writeready:recheck-assistants';

/** Makes every watcher look again at once. */
export function recheckAssistants(): void {
  window.dispatchEvent(new Event(RECHECK_EVENT));
}

/** The student is typing in a text box of the page (not the live test's). */
function typing(): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || el.hasAttribute('data-wr-probe')) return false;
  return el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement || el.isContentEditable;
}

function same(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((n, i) => n === b[i]);
}

/**
 * Calls `onChange` with the tools that are on, now and whenever that changes.
 * With no traces the answer is [] at once. With traces it runs the live test
 * (again every few seconds while they stay, when the student comes back to the
 * tab, and on recheckAssistants()), except while the student is typing in the
 * page's own text box: a trace that appears then was added since the last test,
 * so it is a tool that is on, and the test would take focus from the essay.
 * Returns the function that stops watching.
 */
export function watchAssistants(onChange: (names: string[]) => void): () => void {
  let last: string[] | null = null;
  let lastProbe = 0;
  let stopped = false;
  const emit = (next: string[]) => {
    if (stopped || (last && same(last, next))) return;
    last = next;
    onChange(next);
  };
  const check = (force: boolean) => {
    if (stopped || running) return;
    const traces = findAssistants();
    if (traces.length === 0) return emit([]);
    if (typing()) return emit(traces);
    if (document.hidden || !document.hasFocus()) {
      if (!last) emit(traces);
      return;
    }
    if (!force && last && Date.now() - lastProbe < PROBE_EVERY_MS) return;
    lastProbe = Date.now();
    void probeAssistants().then(emit);
  };
  const soon = () => check(false);
  const now = () => check(true);
  const onVisible = () => {
    if (!document.hidden) now();
  };
  now();
  const observer = new MutationObserver(soon);
  observer.observe(document.documentElement, { childList: true });
  if (document.body) observer.observe(document.body, { childList: true });
  const timer = window.setInterval(soon, RECHECK_MS);
  window.addEventListener('focus', now);
  window.addEventListener(RECHECK_EVENT, now);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    stopped = true;
    observer.disconnect();
    window.clearInterval(timer);
    window.removeEventListener('focus', now);
    window.removeEventListener(RECHECK_EVENT, now);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

/**
 * The tools that are on, kept current (see watchAssistants). null while the
 * first live test runs, so a writing mode is not opened before the answer.
 */
export function useWritingAssistants(): string[] | null {
  const [found, setFound] = useState<string[] | null>(() => (findAssistants().length === 0 ? [] : null));
  useEffect(() => watchAssistants(setFound), []);
  return found;
}

// In the console on a page with a tool on: writeready.extensions() lists the
// traces, await writeready.probe() runs the live test.
declare global {
  interface Window {
    writeready?: {
      extensions?: () => { named: string[]; unknown: string[] };
      probe?: () => Promise<string[]>;
    };
  }
}
if (typeof window !== 'undefined') {
  window.writeready = {
    ...window.writeready,
    extensions: () => ({ named: findAssistants(), unknown: unknownInjected() }),
    probe: probeAssistants,
  };
}
