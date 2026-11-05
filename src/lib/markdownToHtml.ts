/**
 * Turns the Markdown an AI draft comes back in into the HTML the blog editor
 * (TipTap) and the post page use. Before this, the draft was put in the editor
 * as it was, so a reader saw the marks themselves: "# Title", "## Heading",
 * "**bold**" and "- item" in one long paragraph.
 *
 * Covers what a blog draft uses: # to ### headings, paragraphs, bullet and
 * numbered lists, **bold**, *italic*, `code` and http(s) links. Text is escaped
 * first, so nothing in the draft can become a tag; the result still goes through
 * sanitizeHtml on the page.
 *
 * A first "# Title" line is dropped by default: the post has its own title.
 */

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** **bold**, *italic*, `code` and [text](https://link) inside one line of already-escaped text. */
function inline(escaped: string): string {
  return escaped
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" rel="noopener noreferrer">$1</a>');
}

export function markdownToHtml(markdown: string, options: { dropTitle?: boolean } = {}): string {
  const dropTitle = options.dropTitle ?? true;
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let paragraph: string[] = [];
  let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
  let seenHeading = false;

  const flushParagraph = () => {
    if (paragraph.length) out.push(`<p>${inline(escapeHtml(paragraph.join(' ')))}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li><p>${inline(escapeHtml(i))}</p></li>`).join('')}</${list.tag}>`);
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      if (level === 1 && !seenHeading && dropTitle) {
        seenHeading = true;
        continue;
      }
      seenHeading = true;
      // The page title is the h1, so # and ## both become h2 and ### an h3.
      out.push(`<h${level >= 3 ? 3 : 2}>${inline(escapeHtml(heading[2]))}</h${level >= 3 ? 3 : 2}>`);
      continue;
    }
    const bullet = /^[-*•]\s+(.+)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(line);
    if (bullet || numbered) {
      flushParagraph();
      const tag = bullet ? 'ul' : 'ol';
      if (list && list.tag !== tag) flushList();
      list ??= { tag, items: [] };
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line)) {
      flushParagraph();
      flushList();
      out.push('<hr>');
      continue;
    }
    flushList();
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return out.join('');
}
