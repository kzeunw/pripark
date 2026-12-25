// Two independent ways onto the page:
//
//   heat    how much the world is paying attention right now (coverage, velocity, communities,
//           expert voices, spread across platforms), decayed by age
//   merit   how much a practitioner would regret missing it, however quiet it is (exploited
//           vulnerabilities, major releases, first-party research, notable papers)
//
// Breaking / Trending come from heat. "On the radar" comes from merit.

import { LEXICON, impactOf, newsiness, isRelease } from './text.js';

const HOUR = 36e5;
const sat = (x, k) => 1 - Math.exp(-x / k); // diminishing returns
const logn = (x, top) => Math.min(1, Math.log1p(Math.max(0, x)) / Math.log1p(top));

export const TUNING = {
  halfLifeHours: 22,
  windowHours: 168,
  liveHours: 72, // older stories can only appear under Earlier
  earlier: 0.36, // how hot a story must have been to be kept as a catch-up item
  trending: 0.27,
  general: 0.42, // stories outside the four fields must be this hot to appear
  breaking: 0.5,
  merit: 0.45,
  cloudMerit: 0.36, // infrastructure news is rarely shared widely, so good first-party posts need less
};

// Product names make up most of the cloud vocabulary, so its words say less about the subject:
// a breach at a cloud company is security news.
const LEX = { security: 0.75, ai: 0.75, dev: 0.75, cloud: 0.6 };

function categorise(c) {
  const votes = { security: 0, ai: 0, dev: 0, cloud: 0 };
  for (const m of c.members) if (m.a.cat) votes[m.a.cat] += 0.8 * m.a.weight;
  const titles = c.members.map((m) => m.a.title).join(' \n ');
  const leads = c.members.map((m) => m.a.text.slice(0, 280)).join(' \n ');
  const n = c.members.length;
  const count = (re, s) => (s.match(re) ?? []).length;
  const lex = {};
  for (const cat of [...Object.keys(votes), 'general']) lex[cat] = (count(LEXICON[cat], titles) + 0.3 * count(LEXICON[cat], leads)) / n;
  for (const cat of Object.keys(votes)) votes[cat] = votes[cat] / n + LEX[cat] * Math.min(2, lex[cat]);
  if (c.signals.some((s) => s.platform === 'kev')) votes.security += 1.5;
  if (c.members.some((m) => m.a.kind === 'outage')) votes.cloud += 1.5;
  const [top, v] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  const fromTech = c.members.some((m) => m.a.feed);
  if (v < 0.6 && c.signals.some((s) => s.platform === 'lobsters')) return { cat: 'dev', techy: true, votes };
  return { cat: v >= 0.6 ? top : 'general', techy: fromTech || v >= 0.6 || lex.general >= 0.5, votes };
}

/** When the event broke. A lone earlier article on the same subject must not backdate a burst. */
export function onset(times) {
  const t = [...times].sort((a, b) => a - b);
  while (t.length >= 4 && t[1] - t[0] > 10 * HOUR) t.shift();
  return t[0];
}

export function scoreStory(c, now = Date.now()) {
  // One vote per newsroom, at its best weight.
  const pubs = new Map();
  for (const { a } of c.members) {
    const p = pubs.get(a.publisher);
    if (!p) pubs.set(a.publisher, { name: a.name, weight: a.weight, at: a.published, feed: a.feed });
    else {
      p.weight = Math.max(p.weight, a.weight);
      p.at = Math.min(p.at, a.published);
    }
  }
  const sig = (p) => c.signals.filter((s) => s.platform === p);
  const strongest = (p) => Math.max(0, ...sig(p).map((s) => s.value));

  // Outlets that only Google News saw still count, at a discount.
  const known = new Set([...pubs.values()].map((p) => p.name.toLowerCase()));
  const extraOutlets = new Set(sig('gnews').flatMap((s) => s.outlets).filter((o) => !known.has(o.toLowerCase())));
  const weightSum = [...pubs.values()].reduce((s, p) => s + p.weight, 0) + 0.35 * extraOutlets.size;
  const coverage = sat(Math.max(0, weightSum - 0.35), 2.6);

  // Expert voices: distinct humans, not posts. A boost is a weaker endorsement than a post.
  const voices = new Map();
  for (const s of c.signals) {
    if ((s.platform !== 'bluesky' && s.platform !== 'mastodon-voice') || s.outlet) continue;
    const w = s.weight * (s.boost ? 0.7 : 1);
    if ((voices.get(s.person)?.w ?? 0) < w) voices.set(s.person, { w, name: s.who, link: s.link, at: s.at });
  }
  for (const { a } of c.members) if (a.person && !voices.has(a.person)) voices.set(a.person, { w: a.weight, name: a.name, link: a.url, at: a.published });
  const voice = sat([...voices.values()].reduce((s, v) => s + v.w, 0), 1.7);

  // Communities, each normalised to what counts as a hit there.
  const accountPull = Math.max(0, ...c.signals.filter((s) => s.platform === 'bluesky').map((s) => 0.6 * logn(s.value, 3000) + 0.4 * logn(s.lift, 12)));
  const crowd = {
    hn: Math.max(logn(strongest('hn'), 900), 0.9 * logn(Math.max(0, ...sig('hn').map((s) => s.comments ?? 0)), 700)),
    lobsters: logn(strongest('lobsters'), 90),
    mastodon: logn(strongest('mastodon'), 500),
    hf: logn(strongest('hf'), 250) * 0.8,
    bluesky: accountPull * 0.85,
    techmeme: sig('techmeme').length ? 0.75 - 0.02 * Math.min(...sig('techmeme').map((s) => s.rank)) : 0,
  };
  const ranked = Object.values(crowd).sort((a, b) => b - a);
  const social = Math.min(1, ranked[0] ** 1.6 * 0.72 + (ranked[1] ?? 0) * 0.2 + (ranked[2] ?? 0) * 0.14);

  // Velocity: the busiest 4 hours of independent pick-ups, if that burst is recent.
  const arrivals = [...[...pubs.values()].filter((p) => p.at > 0).map((p) => ({ t: p.at, w: p.weight })), ...[...voices.values()].map((v) => ({ t: v.at, w: v.w * 0.7 }))].sort((a, b) => a.t - b.t);
  let burst = 0;
  arrivals.forEach((x, i) => {
    let w = 0;
    for (let j = i; j < arrivals.length && arrivals[j].t - x.t <= 4 * HOUR; j++) w += arrivals[j].w;
    burst = Math.max(burst, w * 0.5 ** ((now - x.t) / (18 * HOUR)));
  });
  const velocity = sat(Math.max(0, burst - 0.7), 2);

  const kinds = [pubs.size > 1, crowd.hn > 0 || crowd.lobsters > 0, crowd.mastodon > 0, crowd.bluesky > 0 || voices.size > 0, crowd.techmeme > 0, crowd.hf > 0, extraOutlets.size > 0].filter(Boolean).length;
  const breadth = Math.min(1, kinds / 5);

  const first = onset(c.members.map((m) => m.a.published));
  const lastPickup = Math.max(...[...pubs.values()].map((p) => p.at));
  const age = (now - (first * 0.65 + lastPickup * 0.35)) / HOUR; // fresh pick-ups keep a story alive
  const text = c.members.map((m) => `${m.a.title}. ${m.a.text.slice(0, 200)}`).join('\n');
  const kev = sig('kev').length > 0;
  const impact = impactOf(text) + (kev ? 0.12 : 0);
  const quality = c.members.reduce((s, m) => s + newsiness(m.a.title), 0) / c.members.length;

  // Noisy-or: any one strong signal can carry a story, and agreement between them compounds.
  const raw = 1 - (1 - 0.62 * coverage) * (1 - 0.5 * social) * (1 - 0.42 * voice) * (1 - 0.35 * velocity) * (1 - 0.15 * breadth);
  const fresh = 0.5 ** (Math.max(0, age - 3) / TUNING.halfLifeHours);
  const peak = raw * (1 + impact) * quality; // what the heat was, or would have been, when fresh
  const heat = peak * fresh;

  const { cat, techy } = categorise(c);

  // Merit ignores popularity. It asks who published it and what it is.
  const best = Math.max(...c.members.map((m) => m.a.weight * (m.a.primary ? 1 : 0.8)));
  const release = c.members.some((m) => m.a.kind === 'release' || (m.a.primary && m.a.weight >= 0.55 && isRelease(m.a.title)));
  const outage = c.members.some((m) => m.a.kind === 'outage');
  const paper = c.members.some((m) => m.a.kind === 'paper');
  let merit = 0.5 * best + 0.9 * Math.min(0.3, impact) + 0.12 * coverage + 0.18 * social + 0.14 * voice;
  if (kev) merit = Math.max(merit, 0.72);
  if (outage) merit = Math.max(merit, 0.6);
  if (release) merit = Math.max(merit, 0.35 + 0.45 * best);
  if (paper) merit = 0.25 + 0.55 * crowd.hf + 0.15 * voice;
  const meritLife = kev || release ? 96 : 48;
  merit *= quality * 0.5 ** (Math.max(0, age - 12) / meritLife);
  if (cat === 'general') merit *= 0.6;

  const outlets = pubs.size + extraOutlets.size;
  const sinceFirst = (now - first) / HOUR;
  let status = null;
  if (techy && quality > 0.4) {
    const bar = cat === 'general' ? TUNING.general : TUNING.trending;
    const live = age <= TUNING.liveHours;
    if (live && heat >= TUNING.breaking && sinceFirst <= 14 && outlets >= 3) status = 'breaking';
    else if (live && heat >= bar) status = 'trending';
    else if (live && merit >= (cat === 'cloud' ? TUNING.cloudMerit : TUNING.merit) && cat !== 'general') status = 'radar';
    else if (peak >= bar + TUNING.earlier - TUNING.trending || (release && age > TUNING.liveHours)) status = 'earlier';
  }

  return {
    cat, status, heat, peak, merit, first, lastPickup, kev, release, paper, outlets,
    parts: { coverage, social, voice, velocity, breadth, impact, quality, fresh },
    pubs: [...pubs.values()].sort((a, b) => b.weight - a.weight),
    extraOutlets: [...extraOutlets],
    voices: [...voices.values()].sort((a, b) => b.w - a.w).map(({ name, link }) => ({ name, link })),
    threads: { hn: sig('hn').sort((a, b) => b.value - a.value)[0], lobsters: sig('lobsters')[0] },
    mastodonPeople: strongest('mastodon'), upvotes: strongest('hf'), techmeme: sig('techmeme').length > 0,
  };
}

/** The one link worth following: substantial, original, readable, and the one people share. */
export function pickMain(c) {
  const earliest = Math.min(...c.members.filter((m) => m.a.published).map((m) => m.a.published));
  const shares = new Map();
  for (const s of c.signals) if (s.key) shares.set(s.key, (shares.get(s.key) ?? 0) + 1);
  const value = ({ a }) =>
    a.weight +
    (a.primary ? 0.18 : 0) +
    (a.published && a.published - earliest < HOUR ? 0.1 : 0) +
    Math.min(0.25, 0.1 * (shares.get(a.key) ?? 0)) -
    (a.paywall ? 0.45 : 0) -
    (/\/(video|videos|live|gallery|podcast)s?\//.test(a.url) ? 0.3 : 0) -
    0.3 * (1 - newsiness(a.title));
  return [...c.members].sort((x, y) => value(y) - value(x))[0].a;
}
