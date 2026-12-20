/**
 * A small, strict reader for the legal texts (content/legal). It understands exactly what those files use:
 * # / ## / ### headings, paragraphs, - and 1. lists, > quotes, --- rules, pipe tables, and inline
 * **bold**, *italic*, `code`, [links](/path), e-mail addresses and [[PENDING]] markers. No HTML is ever passed through.
 */

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'b'; c: Inline[] }
  | { t: 'i'; c: Inline[] }
  | { t: 'code'; v: string }
  | { t: 'link'; href: string; c: Inline[] }
  | { t: 'mail'; v: string }
  | { t: 'pending'; v: string };

export type Block =
  | { t: 'p'; id?: string; num?: string; c: Inline[] }
  | { t: 'h3'; id: string; c: Inline[] }
  | { t: 'ul' | 'ol'; items: { num?: string; c: Inline[] }[] }
  | { t: 'quote'; c: Block[] }
  | { t: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { t: 'hr' };

export interface Section { id: string; num?: string; title: string; titleInline: Inline[]; blocks: Block[] }
export interface LegalDocParsed { title: string; updated: string; intro: Block[]; sections: Section[]; outro: Block[] }

const MAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

function textWithMail(s: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of s.matchAll(MAIL)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ t: 'text', v: s.slice(last, i) });
    out.push({ t: 'mail', v: m[0] });
    last = i + m[0].length;
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
  return out;
}

/** Inline parser: scans left to right for the earliest opening marker. */
export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let s = src;
  const rules: { re: RegExp; make: (m: RegExpExecArray) => Inline }[] = [
    { re: /\[\[[^\]]*\]\]/, make: (m) => ({ t: 'pending', v: m[0] }) },
    { re: /`([^`]+)`/, make: (m) => ({ t: 'code', v: m[1] }) },
    { re: /\[([^\]]+)\]\(([^)\s]+)\)/, make: (m) => ({ t: 'link', href: m[2], c: parseInline(m[1]) }) },
    { re: /\*\*(.+?)\*\*/, make: (m) => ({ t: 'b', c: parseInline(m[1]) }) },
    { re: /(?<![*\w])\*(?!\s)([^*]+?)\*(?![*\w])/, make: (m) => ({ t: 'i', c: parseInline(m[1]) }) },
  ];
  while (s) {
    let best: { i: number; m: RegExpExecArray; r: (typeof rules)[number] } | null = null;
    for (const r of rules) {
      const m = r.re.exec(s);
      if (m && (best === null || m.index < best.i)) best = { i: m.index, m, r };
    }
    if (!best) { out.push(...textWithMail(s)); break; }
    if (best.i > 0) out.push(...textWithMail(s.slice(0, best.i)));
    out.push(best.r.make(best.m));
    s = s.slice(best.i + best.m[0].length);
  }
  return out;
}

export function plain(c: Inline[]): string {
  return c.map((n) => ('c' in n ? plain(n.c) : n.v)).join('');
}

const cells = (row: string) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((x) => parseInline(x.trim()));

function parseBlocks(lines: string[], sectionId: string | null): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^---\s*$/.test(line)) { blocks.push({ t: 'hr' }); i++; continue; }
    const h3 = /^###\s+(.*)$/.exec(line);
    if (h3) {
      const key = /^([a-z0-9]+)[).]/i.exec(h3[1])?.[1]?.toLowerCase() ?? String(blocks.length);
      blocks.push({ t: 'h3', id: `${sectionId ?? 'x'}-${key}`, c: parseInline(h3[1]) });
      i++; continue;
    }
    if (line.startsWith('>')) {
      const q: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
      blocks.push({ t: 'quote', c: parseBlocks(q, null) });
      continue;
    }
    if (line.trim().startsWith('|')) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(lines[i]); i++; }
      const [head, , ...body] = rows;
      blocks.push({ t: 'table', head: cells(head), rows: body.map(cells) });
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: { c: Inline[] }[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) { items.push({ c: parseInline(lines[i].replace(/^[-*]\s+/, '')) }); i++; }
      blocks.push({ t: 'ul', items });
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: { num?: string; c: Inline[] }[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        const m = /^(\d+)\.\s+(.*)$/.exec(lines[i])!;
        items.push({ num: m[1], c: parseInline(m[2]) });
        i++;
      }
      blocks.push({ t: 'ol', items });
      continue;
    }
    // paragraph: consecutive non-special lines
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#|>|\||---\s*$|[-*]\s+|\d+\.\s+)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
    if (!para.length) { para.push(lines[i].trim()); i++; }
    const text = para.join(' ');
    const clause = /^(\d+\.\d+)\s+/.exec(text);
    blocks.push(clause
      ? { t: 'p', id: `c${clause[1].replace('.', '-')}`, num: clause[1], c: parseInline(text.slice(clause[0].length)) }
      : { t: 'p', c: parseInline(text) });
  }
  return blocks;
}

export function parseLegal(md: string): LegalDocParsed {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const title = (/^#\s+(.*)$/.exec(lines[0] ?? '')?.[1] ?? '').trim();
  let rest = lines.slice(1);
  // "**Last updated: 20 December 2026**" (any language): the first bold-only line
  const ui = rest.findIndex((l) => /^\*\*[^*]+\*\*\s*$/.test(l.trim()));
  let updated = '';
  if (ui >= 0 && ui < 4) {
    updated = rest[ui].trim().replace(/^\*\*|\*\*$/g, '').replace(/^[^:：]+[:：]\s*/, '');
    rest = rest.filter((_, k) => k !== ui);
  }
  const sections: Section[] = [];
  const introLines: string[] = [];
  let cur: { head: string; lines: string[] } | null = null;
  const flush = () => {
    if (!cur) return;
    const m = /^(\d+)\.\s+(.*)$/.exec(cur.head);
    const id = m ? `s${m[1]}` : `sec-${sections.length + 1}`;
    const titleInline = parseInline(m ? m[2] : cur.head);
    sections.push({ id, num: m?.[1], title: plain(titleInline), titleInline, blocks: parseBlocks(cur.lines, id) });
  };
  for (const l of rest) {
    const h2 = /^##\s+(.*)$/.exec(l);
    if (h2) { flush(); cur = { head: h2[1].trim(), lines: [] }; continue; }
    (cur ? cur.lines : introLines).push(l);
  }
  flush();
  // the company line after the last --- belongs to the whole document, not the last section
  let outro: Block[] = [];
  const last = sections.at(-1);
  if (last) {
    const k = last.blocks.map((b) => b.t).lastIndexOf('hr');
    if (k >= 0) { outro = last.blocks.slice(k + 1); last.blocks = last.blocks.slice(0, k); }
  }
  const intro = parseBlocks(introLines, null).filter((b, k, arr) => !(b.t === 'hr' && k === arr.length - 1));
  return { title, updated, intro, sections, outro };
}
