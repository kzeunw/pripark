// Automatic summaries: the clearest lead available across a story's sources.
// Written summaries (see desk.js) replace these when they exist.

import { fetchText } from './http.js';
import { toText, decodeEntities } from './feed.js';
import { tokens } from './text.js';

const BOILER = [
  /The post .+ (appeared first|first appeared) on .+$/s, /\[(\.\.\.|…|&hellip;)\]/g, /\b(Read more|Continue reading|Read full (story|article)|Read the (full|rest)[^.]*|Comments?|Learn more)\s*(→|»|\.\.\.)?\s*$/i,
  /^(Written by|By|Posted by|Author):?\s[^\n]{0,200}\n/i, /^(Introduction|Overview|Summary|Abstract|TL;DR:?)\s*\n/i, /https?:\/\/\S+/g,
  /^\s*(Posted by .+? on [A-Z][a-z]{2} \d+)\s*/i, /Article URL:.*$/s,
];

export function cleanLead(text = '') {
  let s = text.trim();
  for (const re of BOILER) s = s.replace(re, ' ');
  return s.replace(/\s+/g, ' ').replace(/\s+([.,;:])/g, '$1').trim();
}

const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
const ABBREV = /(?:\b(?:[A-Z]|U\.S|U\.K|E\.U|Mr|Mrs|Ms|Dr|St|Inc|Corp|Ltd|Co|vs|No|Gov|Sen|Rep|Jr|Sr|e\.g|i\.e|etc|approx)\.)\s*$/;

export function sentences(text) {
  const out = [];
  for (const { segment } of segmenter.segment(text)) {
    if (out.length && ABBREV.test(out.at(-1))) out[out.length - 1] += segment;
    else out.push(segment);
  }
  return out.map((x) => x.trim()).filter(Boolean);
}
/** Up to `max` characters, cut at a sentence end whenever there is one. */
export function trimToSentences(text, max = 330) {
  let out = '';
  for (const s of sentences(text)) {
    if ((out + ' ' + s).trim().length > max) break;
    out = `${out} ${s}`.trim();
  }
  if (out.length >= 60) return out;
  if (text.length <= max) return text;
  return text.slice(0, max).replace(/[\s,;:–—-]+\S*$/, '') + '…';
}

const publicHost = (url) => {
  const h = new URL(url).hostname;
  return h.includes('.') && !/^[\d.]+$|:|\.(local|internal|localhost|lan|home|arpa)$/i.test(h);
};

/** Read a page's own description and opening paragraphs. */
export async function readLead(url) {
  if (!publicHost(url)) return '';
  const { text: html } = await fetchText(url, { timeout: 8000, accept: 'text/html' });
  const metas = [...html.slice(0, 200_000).matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const meta = (name) => {
    const tag = metas.find((t) => new RegExp(`(?:name|property)=["']${name}["']`, 'i').test(t));
    return tag ? decodeEntities(/content=(?:"([^"]*)"|'([^']*)')/i.exec(tag)?.slice(1).find(Boolean) ?? '') : '';
  };
  const desc = [meta('og:description'), meta('description'), meta('twitter:description')].sort((a, b) => b.length - a.length)[0] ?? '';
  const body = /<(article|main)\b[\s\S]*?<\/\1>/i.exec(html)?.[0] ?? html;
  const paras = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => toText(m[1]).replace(/\s+/g, ' '))
    .filter((p) => p.length > 80 && !/cookie|subscribe|newsletter|sign up|javascript|all rights reserved/i.test(p))
    .slice(0, 3);
  return cleanLead([desc, ...paras.filter((p) => !desc || !p.startsWith(desc.slice(0, 40)))].join(' ')).slice(0, 900);
}

/** Pick the lead that says the most about the story beyond repeating its headline. */
export function autoSummary(title, main, members, enriched) {
  const head = new Set(tokens(title));
  let best = { score: -1, text: '', from: '' };
  for (const a of members) {
    for (const raw of [enriched[a.key]?.text, a.text]) {
      const text = trimToSentences(cleanLead(raw));
      if (text.length < 50 || /^(re:|on (mon|tue|wed|thu|fri|sat|sun))/i.test(text)) continue;
      const t = tokens(text);
      const fresh = new Set(t.filter((x) => !head.has(x))).size;
      const onTopic = t.filter((x) => head.has(x)).length;
      const score = Math.min(1, fresh / 18) + Math.min(0.5, onTopic / 6) + 0.4 * a.weight + (a.key === main.key ? 0.25 : 0) + (text.endsWith('…') ? -0.25 : 0);
      if (score > best.score) best = { score, text, from: a.name };
    }
  }
  return { text: best.text, from: best.from };
}
