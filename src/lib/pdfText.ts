// Text rules for the PDFs, with no browser code, so the server can use them too.

// jsPDF's built-in Helvetica only has Latin-1 glyphs; anything else prints as
// garbage or nothing. Map the usual typographic characters (smart quotes from
// phone keyboards, dashes, the Uzbek o-tutuq) to plain ones, drop invisible
// ones and emoji, strip accents the font lacks, and only then fall back to "?".
const REPLACEMENTS: [RegExp, string][] = [
  [/\r\n?/g, "\n"],
  [/\t/g, "    "],
  [/[\u{2018}\u{2019}\u{201A}\u{201B}\u{2032}\u{2BB}\u{2BC}\u{2BD}]/gu, "'"],
  [/[\u{201C}\u{201D}\u{201E}\u{201F}\u{2033}]/gu, '"'],
  [/[\u{2010}-\u{2015}\u{2212}]/gu, "-"],
  [/\u{2026}/gu, "..."],
  [/[\u{2192}\u{21D2}\u{27F6}\u{279D}]/gu, "->"],
  [/[\u{2190}\u{21D0}]/gu, "<-"],
  [/\u{2248}/gu, "~"],
  [/\u{2264}/gu, "<="],
  [/\u{2265}/gu, ">="],
  [/[\u{2022}\u{2023}\u{2043}\u{25AA}\u{25CF}]/gu, "-"],
  [/\u{20AC}/gu, "EUR"],
  [/[\u{2000}-\u{200A}\u{202F}\u{205F}\u{3000}]/gu, " "],
  [/[\u{200B}\u{200C}\u{2060}\u{FEFF}\u{AD}]/gu, ""],
  [/\u{200D}/gu, ""],
  [/\p{Variation_Selector}/gu, ""],
  [/ *\p{Extended_Pictographic}/gu, ""],
  [/[\p{Emoji_Modifier}\p{Regional_Indicator}\u{E0020}-\u{E007F}]/gu, ""],
];

// Control characters other than the line break have no glyph at all.
const isControl = (code: number) => (code < 32 && code !== 10) || (code >= 127 && code < 160);

export function pdfSafe(text: string): string {
  let out = text;
  for (const [pattern, replacement] of REPLACEMENTS) out = out.replace(pattern, replacement);
  out = Array.from(out)
    .filter((ch) => !isControl(ch.codePointAt(0) ?? 0))
    .join("");
  return out.replace(/[^\n\x20-\x7E\xA0-\xFF]/gu, (ch) => {
    const plain = ch.normalize("NFKD").replace(/[\u{300}-\u{36F}]/gu, "");
    return /^[\x20-\x7E\xA0-\xFF]+$/.test(plain) ? plain : "?";
  });
}

export function isPdfSrc(src: string): boolean {
  return src.startsWith("data:application/pdf") || /\.pdf(\?|$)/i.test(src);
}
