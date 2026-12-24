// Groups articles from different outlets that report the same event into one story.
//
// Similarity = IDF-weighted cosine over headline (heavy) + lead (light), nudged by shared
// named entities and shared CVE ids. Merging compares against both the closest member and the
// cluster as a whole, which prevents A~B~C chains from gluing unrelated stories together.

import { tokens, entities, cvesIn, isRoundup } from './text.js';

const HOUR = 36e5;

export function buildIndex(articles) {
  const df = new Map();
  const docs = articles.map((a) => {
    const tf = new Map();
    for (const t of tokens(a.title)) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of tokens(a.text.slice(0, 280))) tf.set(t, (tf.get(t) ?? 0) + 0.35);
    for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    return tf;
  });
  const N = Math.max(50, articles.length);
  const idf = (t) => Math.log(1 + N / (1 + (df.get(t) ?? 0)));
  const vectorise = (tf) => {
    const v = new Map();
    let n = 0;
    for (const [t, c] of tf) {
      const w = (1 + Math.log(1 + c)) * idf(t) * Math.min(1, 0.4 + c * 0.6);
      v.set(t, w);
      n += w * w;
    }
    n = Math.sqrt(n) || 1;
    for (const [t, w] of v) v.set(t, w / n);
    return v;
  };
  return {
    idf,
    vectors: docs.map(vectorise),
    vectorOf: (text) => {
      const tf = new Map();
      for (const t of tokens(text)) tf.set(t, (tf.get(t) ?? 0) + 1);
      return vectorise(tf);
    },
  };
}

export function cosine(a, b) {
  if (a.size > b.size) [a, b] = [b, a];
  let s = 0;
  for (const [t, w] of a) s += w * (b.get(t) ?? 0);
  return s;
}

const overlap = (a, b) => {
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n;
};

const BEST = 0.4; // closest member must be at least this similar
const WHOLE = 0.27; // and the cluster centroid at least this

export function cluster(articles) {
  const index = buildIndex(articles);
  const feats = articles.map((a, i) => ({
    i, a, v: index.vectors[i], ents: entities(a.title), cves: cvesIn(a.title + ' ' + a.text), solo: isRoundup(a.title) || a.kind === 'paper',
  }));
  feats.sort((x, y) => x.a.published - y.a.published);

  let clusters = [];
  const posting = new Map(); // token -> clusters containing it, to avoid all-pairs work

  const similarity = (f, m) => {
    const cveHit = f.cves.length <= 3 && m.cves.length <= 3 && f.cves.some((c) => m.cves.includes(c));
    const entHits = overlap(f.ents, m.ents);
    const bothNamed = f.ents.size > 0 && m.ents.size > 0;
    return cosine(f.v, m.v) + (cveHit ? 0.35 : 0) + Math.min(0.12, entHits * 0.04) - (bothNamed && entHits === 0 ? 0.06 : 0);
  };

  const findHome = (f, not) => {
    if (f.solo) return null;
    let best = null;
    const strongest = [...f.v].sort((x, y) => y[1] - x[1]).slice(0, 12).map(([t]) => t);
    for (const c of new Set(strongest.flatMap((t) => [...(posting.get(t) ?? [])]))) {
      if (c === not || c.solo || !c.members.length || Math.abs(f.a.published - c.last) > 60 * HOUR) continue;
      const top = Math.max(...c.members.map((m) => similarity(f, m)));
      if (top < BEST) continue;
      const whole = cosine(f.v, c.centroid) / c.norm;
      if (whole < WHOLE && top < 0.62) continue;
      const s = top * 0.6 + whole * 0.4;
      if (!best || s > best.s) best = { c, s };
    }
    return best?.c;
  };

  const add = (c, f) => {
    c.members.push(f);
    c.last = Math.max(c.last, f.a.published);
    for (const [t, w] of f.v) {
      c.centroid.set(t, (c.centroid.get(t) ?? 0) + w);
      if (!posting.has(t)) posting.set(t, new Set());
      posting.get(t).add(c);
    }
    c.norm = Math.sqrt([...c.centroid.values()].reduce((s, w) => s + w * w, 0)) || 1;
  };

  for (const f of feats) {
    let c = findHome(f);
    if (!c) clusters.push((c = { members: [], centroid: new Map(), norm: 1, last: 0, solo: f.solo }));
    add(c, f);
  }

  // Second look for loners: the report that connects them may have arrived after they did.
  for (const c of clusters) {
    if (c.members.length !== 1) continue;
    const home = findHome(c.members[0], c);
    if (home) add(home, c.members.pop());
  }
  clusters = clusters.filter((c) => c.members.length);
  return { index, clusters };
}

/** Attach attention signals to clusters: by exact link, by CVE id, or by strong text match. */
export function attachSignals(clusters, index, signals) {
  const byKey = new Map();
  const byCve = new Map();
  for (const c of clusters) {
    c.signals = [];
    for (const m of c.members) {
      byKey.set(m.a.key, c);
      if (m.cves.length <= 4) for (const id of m.cves) byCve.set(id, [...new Set([...(byCve.get(id) ?? []), c])]);
    }
  }
  const unmatched = [];
  for (const s of signals) {
    if (s.key) {
      const c = byKey.get(s.key);
      if (c) c.signals.push(s);
      else unmatched.push(s);
    } else if (s.cve) {
      const hit = byCve.get(s.cve) ?? [];
      hit.forEach((c) => c.signals.push(s));
      if (!hit.length) unmatched.push(s);
    } else if (s.title) {
      // Google News lists several headlines per topic: any of them may be the match.
      const texts = [s.title, ...(s.alt ?? [])].slice(0, 5);
      const need = s.loose ? 0.44 : 0.4;
      let best = null;
      for (const text of texts) {
        const v = index.vectorOf(text);
        const ents = entities(text);
        for (const c of clusters) {
          if (Math.abs((s.at ?? c.last) - c.last) > 72 * HOUR) continue;
          const sim = Math.max(...c.members.map((m) => cosine(v, m.v) + Math.min(0.08, overlap(ents, m.ents) * 0.03)));
          if (sim >= need && (!best || sim > best.sim)) best = { c, sim };
        }
      }
      if (best) best.c.signals.push(s);
      else unmatched.push(s);
    }
  }
  return unmatched;
}
