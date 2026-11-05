import { sanitizeHtml } from './sanitizeHtml';

export interface OutlineItem { id: string; text: string }

/**
 * Gives every h2 of a cleaned post an id, so the page can link to it, and lists them
 * for the "In this article" rail. The ids are made here, after cleaning, from the
 * heading's own text; nothing from the stored HTML is used as an id.
 */
export function withHeadingIds(safeHtml: string): { html: string; outline: OutlineItem[] } {
  if (typeof DOMParser === 'undefined' || !safeHtml) return { html: safeHtml, outline: [] };
  const doc = new DOMParser().parseFromString(`<body>${safeHtml}</body>`, 'text/html');
  const outline: OutlineItem[] = [];
  doc.body.querySelectorAll('h2').forEach((h, i) => {
    const text = (h.textContent ?? '').trim();
    if (!text) return;
    const id = `s${i + 1}-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`;
    h.id = id;
    outline.push({ id, text });
  });
  return { html: doc.body.innerHTML, outline };
}

/** The outline of a post as the page will show it (HTML posts only). */
export function articleOutline(content: string): OutlineItem[] {
  return content.trimStart().startsWith('<') ? withHeadingIds(sanitizeHtml(content)).outline : [];
}
