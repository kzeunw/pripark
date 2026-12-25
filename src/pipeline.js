// collect -> remember -> cluster -> score -> choose link and summary -> data/feed.json -> archive

import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { collect } from './collect.js';
import { cluster, attachSignals } from './cluster.js';
import { scoreStory, pickMain, TUNING } from './score.js';
import { autoSummary, readLead } from './summary.js';
import { mapLimit } from './http.js';
import { applyEdits } from './desk.js';
import { archiveEdition } from './archive.js';
import { readJson, writeJson } from './store.js';

const HOUR = 36e5;
const LIMITS = { trending: 28, radarPerCategory: 9, earlier: 40, enrichPerRun: 40 };
const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 10);

/** Fold freshly collected articles into the rolling window. */
export function remember(items, articles, now) {
  for (const a of articles) {
    if (!a.published || !a.title) continue;
    const p = items[a.key];
    if (!p) items[a.key] = { ...a, seen: now };
    else {
      const richer = a.feed && !p.feed ? a : p;
      items[a.key] = {
        ...p, ...(a.feed || !p.feed ? { title: a.title, name: a.name, weight: Math.max(a.weight, p.weight), kind: a.kind ?? p.kind } : {}),
        cat: (a.feed && a.cat) || p.cat || a.cat, primary: p.primary || a.primary, feed: p.feed || a.feed, person: p.person ?? a.person,
        text: a.kind === 'outage' || (a.text ?? '').length > (p.text ?? '').length ? a.text : p.text, url: richer.url,
        published: Math.min(p.published, a.published),
      };
    }
  }
  for (const [k, a] of Object.entries(items)) if (now - a.published > TUNING.windowHours * HOUR) delete items[k];
}

/** A story keeps its id while its membership shifts, by majority vote of its members. */
export function assignIds(clusters, itemStory) {
  const taken = new Set();
  const bySize = [...clusters].sort((a, b) => b.members.length - a.members.length);
  for (const c of bySize) {
    const votes = new Map();
    for (const m of c.members) {
      const id = itemStory[m.a.key];
      if (id && !taken.has(id)) votes.set(id, (votes.get(id) ?? 0) + 1);
    }
    c.id = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!c.id) {
      c.id = hash(c.members[0].a.key);
      while (taken.has(c.id)) c.id = hash(c.id);
    }
    taken.add(c.id);
  }
  return Object.fromEntries(clusters.flatMap((c) => c.members.map((m) => [m.a.key, c.id])));
}

/** The complete list of vulnerabilities CISA confirmed as exploited, grouped by product. */
export function exploitedList(signals, now) {
  const groups = new Map();
  for (const s of signals) {
    if (s.platform !== 'kev' || now - s.at > 8 * 24 * HOUR) continue;
    const label = s.product.toLowerCase().includes(s.vendor.toLowerCase()) || /multiple products/i.test(s.vendor) ? s.product : `${s.vendor} ${s.product}`;
    const key = `${s.vendor}|${s.at}`;
    const g = groups.get(key) ?? { id: `kev-${hash(key)}`, labels: new Set(), at: s.at, due: s.due, cves: [], text: s.text, ransomware: false };
    g.labels.add(label);
    g.cves.push(s.cve);
    g.ransomware ||= s.ransomware;
    if (s.due < g.due) g.due = s.due;
    groups.set(key, g);
  }
  return [...groups.values()]
    .map(({ labels, ...g }) => ({ ...g, product: [...labels].sort((a, b) => a.length - b.length)[0], cves: g.cves.sort().reverse() }))
    .sort((a, b) => b.at - a.at || a.product.localeCompare(b.product));
}

const publicStory = (c, s, main, state) => ({
  id: c.id, status: s.status, category: s.cat, title: main.title, url: main.url, source: main.name, paywall: main.paywall,
  first: s.first, updated: s.lastPickup, shown: state.shown[c.id], heat: +s.heat.toFixed(3), peak: +s.peak.toFixed(3), merit: +s.merit.toFixed(3),
  outlets: s.outlets, outletNames: [...new Set([...s.pubs.map((p) => p.name), ...s.extraOutlets])].slice(0, 14),
  voices: s.voices.slice(0, 6), kev: s.kev, release: s.release, paper: s.paper, upvotes: s.upvotes, techmeme: s.techmeme, mastodon: s.mastodonPeople,
  hn: s.threads.hn && { points: s.threads.hn.value, comments: s.threads.hn.comments, link: s.threads.hn.link },
  lobsters: s.threads.lobsters && { points: s.threads.lobsters.value, comments: s.threads.lobsters.comments, link: s.threads.lobsters.link },
  parts: Object.fromEntries(Object.entries(s.parts).map(([k, v]) => [k, +v.toFixed(2)])),
  links: [...new Map([...c.members].sort((a, b) => b.a.weight - a.a.weight).map((m) => [m.a.publisher, m])).values()]
    .filter((m) => m.a.key !== main.key).slice(0, 6).map((m) => ({ name: m.a.name, title: m.a.title, url: m.a.url })),
});

export async function refresh({ log = () => {} } = {}) {
  const t0 = Date.now();
  const state = readJson('state.json', {});
  state.items ??= {};
  state.signals ??= [];
  state.itemStory ??= {};
  state.shown ??= {};
  state.enriched ??= {};

  const got = await collect(state);
  const now = Date.now();
  const okCount = got.health.filter((h) => h.ok).length;
  if (okCount < got.health.length * 0.2) throw new Error(`only ${okCount}/${got.health.length} sources reachable; keeping the previous edition`);

  remember(state.items, got.articles, now);
  // Keep the strongest reading of each signal for a while: front pages rotate, attention was real.
  const sigs = new Map(state.signals.filter((s) => now - s.kept < 72 * HOUR).map((s) => [s.sid, s]));
  for (const s of got.signals) {
    const sid = [s.platform, s.person ?? '', s.key ?? s.cve ?? hash(s.title ?? '')].join('|');
    const p = sigs.get(sid);
    sigs.set(sid, p && p.value > s.value ? { ...p, kept: now } : { ...s, sid, kept: now });
  }
  state.signals = [...sigs.values()];

  const { clusters, index } = cluster(Object.values(state.items));
  attachSignals(clusters, index, state.signals);
  state.itemStory = assignIds(clusters, state.itemStory);

  const scored = clusters.map((c) => ({ c, s: scoreStory(c, now), main: pickMain(c) })).filter((x) => x.s.status);
  const pick = (st, by, n) => scored.filter((x) => x.s.status === st).sort((a, b) => b.s[by] - a.s[by]).slice(0, n);
  const radar = ['security', 'ai', 'dev', 'cloud'].flatMap((cat) => {
    let papers = 0;
    return pick('radar', 'merit', Infinity).filter((x) => x.s.cat === cat && (!x.s.paper || ++papers <= 4)).slice(0, LIMITS.radarPerCategory);
  });
  const chosen = [...pick('breaking', 'heat', 6), ...pick('trending', 'heat', LIMITS.trending), ...radar, ...pick('earlier', 'peak', LIMITS.earlier)];

  const thin = chosen.filter((x) => !state.enriched[x.main.key] && !x.main.paywall && x.main.kind !== 'outage' && (x.main.text ?? '').length < 220).slice(0, LIMITS.enrichPerRun);
  const leads = await mapLimit(thin, 12, (x) => readLead(x.main.url));
  thin.forEach((x, i) => (state.enriched[x.main.key] = { text: leads[i].ok ? leads[i].value : '', at: now }));

  for (const x of chosen) state.shown[x.c.id] ??= now;
  const stories = chosen.map((x) => {
    const story = publicStory(x.c, x.s, x.main, state);
    const sum = autoSummary(story.title, x.main, x.c.members.map((m) => m.a), state.enriched);
    return { ...story, summary: sum.text, summaryFrom: sum.from, auto: true };
  });

  const alive = new Set(clusters.map((c) => c.id));
  for (const id of Object.keys(state.shown)) if (!alive.has(id)) delete state.shown[id];
  for (const [k, e] of Object.entries(state.enriched)) if (now - e.at > 9 * 24 * HOUR) delete state.enriched[k];

  const feed = {
    generated: now, took: now - t0,
    stats: { sources: got.health.length, reachable: okCount, articles: Object.keys(state.items).length, stories: clusters.length },
    failing: got.health.filter((h) => !h.ok).map((h) => ({ name: h.name, error: h.error })),
    stories, exploited: exploitedList(state.signals, now),
  };
  writeJson('state.json', state);
  writeJson('feed.json', feed);
  const archive = archiveEdition(applyEdits(feed, readJson('edits.json', {})), now);
  const n = (st) => stories.filter((s) => s.status === st).length;
  log(`${new Date(now).toLocaleTimeString()}  ${okCount}/${got.health.length} sources, ${feed.stats.articles} articles, ${clusters.length} stories -> ${n('breaking')} breaking, ${n('trending')} trending, ${n('radar')} radar, ${n('earlier')} earlier, ${archive.total} archived (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  return feed;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await refresh({ log: console.log });
