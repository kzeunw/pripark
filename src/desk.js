// The editor's desk: where an editor (a person, or a scheduled Claude task) turns raw
// clusters into written entries. The pipeline works without it; the page is better with it.
//
//   npm run desk                     print the stories that need an edit, as JSON
//   npm run desk -- apply FILE.json  validate and save edits: { "<story id>": { ... } }
//
// An edit: { headline, summary, why, category?, main?, hide?, mergeInto? }
//   headline  <= 110 chars, plain and specific
//   summary   2-3 sentences: what happened, the key facts, what is still unknown
//   why       <= 160 chars: why someone specialising in the field should care
//   main      a URL from that story's own sources
//   hide      true for anything that is not worth a specialist's time
//   mergeInto id of the story this one duplicates

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readJson, writeJson } from './store.js';
import { cleanLead } from './summary.js';
import { urlKey } from './text.js';

const CATS = new Set(['security', 'ai', 'dev', 'cloud', 'general']);
const MAX = { headline: 110, summary: 520, why: 160 };

/** Overlay saved edits on a machine-made feed. Pure; used by the server on every request. */
export function applyEdits(feed, edits) {
  const ids = new Set(feed.stories.map((s) => s.id));
  const stories = [];
  for (const s of feed.stories) {
    const e = edits[s.id];
    if (!e) {
      stories.push(s);
      continue;
    }
    if (e.hide || (e.mergeInto && ids.has(e.mergeInto) && !edits[e.mergeInto]?.hide && !edits[e.mergeInto]?.mergeInto)) continue;
    const alt = e.main && s.links.find((l) => urlKey(l.url) === urlKey(e.main));
    stories.push({
      ...s, title: e.headline ?? s.title, summary: e.summary ?? s.summary, auto: !e.summary, why: e.why, category: e.category ?? s.category,
      ...(alt ? { url: alt.url, source: alt.name, paywall: false, links: [{ name: s.source, title: s.title, url: s.url }, ...s.links.filter((l) => l !== alt)] } : {}),
    });
  }
  return { ...feed, stories };
}

/** Stories with no edit yet, or whose coverage has grown a lot since the edit was written. */
export function pending(feed, edits, state) {
  const members = new Map();
  for (const [key, id] of Object.entries(state.itemStory ?? {})) members.set(id, [...(members.get(id) ?? []), key]);
  return feed.stories
    .filter((s) => {
      const e = edits[s.id];
      return !e || (!e.hide && s.outlets >= e.outlets + 3 && s.outlets >= e.outlets * 1.5);
    })
    .map((s) => ({
      id: s.id, status: s.status, category: s.category, outlets: s.outlets, first: new Date(s.first).toISOString(), main: s.url,
      sources: (members.get(s.id) ?? []).map((k) => state.items[k]).filter(Boolean).sort((a, b) => b.weight - a.weight).slice(0, 6)
        .map((a) => ({ name: a.name, title: a.title, url: a.url, text: cleanLead(state.enriched?.[a.key]?.text || a.text || '').slice(0, 700) })),
      previous: edits[s.id] && { headline: edits[s.id].headline, summary: edits[s.id].summary },
    }));
}

export function validate(input, feed) {
  const byId = new Map(feed.stories.map((s) => [s.id, s]));
  const good = {}, problems = [];
  for (const [id, e] of Object.entries(input)) {
    const s = byId.get(id);
    const bad = (msg) => problems.push(`${id}: ${msg}`);
    if (!s) { bad('no such story on the page'); continue; }
    if (e.hide) { good[id] = { hide: true, outlets: s.outlets, at: Date.now() }; continue; }
    if (e.mergeInto) {
      if (!byId.has(e.mergeInto) || e.mergeInto === id) { bad('mergeInto must be another story on the page'); continue; }
      good[id] = { mergeInto: e.mergeInto, outlets: s.outlets, at: Date.now() };
      continue;
    }
    let ok = true;
    for (const k of ['headline', 'summary']) if (typeof e[k] !== 'string' || !e[k].trim()) { bad(`${k} is required`); ok = false; }
    for (const [k, n] of Object.entries(MAX)) if (e[k] && e[k].length > n) { bad(`${k} is ${e[k].length} chars, max ${n}`); ok = false; }
    if (e.category && !CATS.has(e.category)) { bad(`unknown category ${e.category}`); ok = false; }
    if (e.main && ![s.url, ...s.links.map((l) => l.url)].some((u) => urlKey(u) === urlKey(e.main))) { bad('main must be one of the story\'s sources'); ok = false; }
    if (ok) good[id] = { headline: e.headline.trim(), summary: e.summary.trim(), why: e.why?.trim(), category: e.category, main: e.main, outlets: s.outlets, at: Date.now() };
  }
  return { good, problems };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const feed = readJson('feed.json', null);
  if (!feed) throw new Error('No edition yet: run `npm run refresh` first.');
  const edits = readJson('edits.json', {});
  const [cmd, file] = process.argv.slice(2);
  if (cmd === 'apply') {
    const { good, problems } = validate(JSON.parse(readFileSync(file, 'utf8')), feed);
    const cutoff = Date.now() - 14 * 24 * 36e5;
    const kept = Object.fromEntries(Object.entries({ ...edits, ...good }).filter(([, e]) => e.at > cutoff));
    writeJson('edits.json', kept);
    console.log(`Saved ${Object.keys(good).length} edits.${problems.length ? `\nRejected:\n  ${problems.join('\n  ')}` : ''}`);
    if (problems.length) process.exitCode = 1;
  } else {
    console.log(JSON.stringify(pending(feed, edits, readJson('state.json', {})), null, 1));
  }
}
