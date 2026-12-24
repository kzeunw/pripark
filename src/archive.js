// The permanent record: every entry that ever reached the page, one file per month.
//
//   data/archive/index.json     { total, months: [{ id: "2026-12", count }] }
//   data/archive/2026-12.json   entries first shown that month, newest first
//
// Entries are added and improved, never removed. If a file that should exist is missing or
// damaged, this throws instead of starting over, so a bad read can never erase history.

import { readJsonStrict, writeJson } from './store.js';
import { urlKey } from './text.js';

const RANK = { breaking: 4, trending: 3, exploited: 3, radar: 2, earlier: 1 };
const monthOf = (t) => new Date(t).toISOString().slice(0, 7);

const fromStory = (s) => ({
  id: s.id, status: s.status, category: s.category, title: s.title, summary: s.summary, why: s.why, auto: s.auto || undefined,
  url: s.url, source: s.source, paywall: s.paywall || undefined, first: s.first, shown: s.shown, outlets: s.outlets,
  links: s.links.slice(0, 5), hn: s.hn && { points: s.hn.points, comments: s.hn.comments, link: s.hn.link },
});

const fromExploited = (g, now) => ({
  id: g.id, status: 'exploited', category: 'security', title: g.product, summary: g.text, cves: g.cves, due: g.due,
  url: `https://nvd.nist.gov/vuln/detail/${g.cves[0]}`, source: 'NVD', first: g.at, shown: now, outlets: 1, links: [],
});

/** Combine what is on record with the newest version of the same entry. */
export function mergeEntry(old, next) {
  const keepText = !old.auto && next.auto; // a written summary is never replaced by an automatic one
  return {
    ...old, ...next, ...(keepText ? { title: old.title, summary: old.summary, why: old.why, category: old.category, auto: undefined } : {}),
    id: old.id, shown: old.shown, first: Math.min(old.first, next.first),
    status: RANK[next.status] > RANK[old.status] ? next.status : old.status,
    outlets: Math.max(old.outlets, next.outlets),
    links: next.links.length >= old.links.length ? next.links : old.links,
    hn: (next.hn?.points ?? 0) >= (old.hn?.points ?? 0) ? next.hn : old.hn,
  };
}

/** Record everything on the given edition. `edition` already has written edits applied. */
export function archiveEdition(edition, now = Date.now()) {
  const index = readJsonStrict('archive/index.json', { total: 0, months: [] });
  const known = new Set(index.months.map((m) => m.id));
  const files = new Map();
  const load = (id) => {
    if (!files.has(id)) {
      const entries = readJsonStrict(`archive/${id}.json`, known.has(id) ? undefined : []);
      files.set(id, { entries, before: JSON.stringify(entries) });
    }
    return files.get(id).entries;
  };

  // Anything still on the page was first shown in the last few weeks.
  const recent = [...known].sort().slice(-2);
  const incoming = [...edition.stories.map(fromStory), ...edition.exploited.map((g) => fromExploited(g, now))];
  for (const id of new Set([...recent, ...incoming.map((e) => monthOf(e.shown))])) load(id);

  const byId = new Map(), byUrl = new Map();
  for (const { entries } of files.values()) for (const e of entries) {
    byId.set(e.id, e);
    if (e.status !== 'exploited') byUrl.set(urlKey(e.url), e);
  }
  for (const e of incoming) {
    const old = byId.get(e.id) ?? (e.status === 'exploited' ? undefined : byUrl.get(urlKey(e.url)));
    if (old) Object.assign(old, mergeEntry(old, e));
    else {
      load(monthOf(e.shown)).push(e);
      byId.set(e.id, e);
      if (e.status !== 'exploited') byUrl.set(urlKey(e.url), e);
    }
  }

  const counts = new Map(index.months.map((m) => [m.id, m.count]));
  for (const [id, f] of files) {
    f.entries.sort((a, b) => b.shown - a.shown || b.first - a.first);
    if (f.entries.length < (counts.get(id) ?? 0)) throw new Error(`archive for ${id} would shrink; refusing to save`);
    if (f.entries.length) counts.set(id, f.entries.length);
    if (JSON.stringify(f.entries) !== f.before) writeJson(`archive/${id}.json`, f.entries);
  }
  const months = [...counts].map(([id, count]) => ({ id, count })).sort((a, b) => b.id.localeCompare(a.id));
  const next = { total: months.reduce((s, m) => s + m.count, 0), months };
  writeJson('archive/index.json', next);
  return next;
}
