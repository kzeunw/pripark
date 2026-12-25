// Turns every configured source into two flat lists:
//   articles: { key, url, title, text, publisher, name, cat, weight, primary, paywall, published, feed }
//   signals:  { platform, key?|title?|cve?, value, ... }   (attention paid to an article or topic)

import { createHash } from 'node:crypto';
import { fetchText, fetchJson, mapLimit } from './http.js';
import { parseFeed, toText, decodeEntities } from './feed.js';
import { urlKey, cleanUrl, domainOf, isHttp } from './text.js';
import { FEEDS, RADARS, STATUS_PAGES, CLOUD_STATUS, BLUESKY, MASTODON, NOT_ARTICLES, PAYWALLED } from '../config/sources.js';

const HOUR = 36e5;
const clip = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s);

/** Known publishers by domain, so a link found on social media gets its outlet's real weight. */
const KNOWN = new Map();
for (const f of FEEDS) {
  const d = f.publisher ?? domainOf(f.url.includes('feedburner') ? (f.id === 'thn' ? 'https://thehackernews.com' : 'https://cloud.google.com') : f.url);
  f.publisher = { 'feeds.bloomberg.com': 'bloomberg.com', 'rss.nytimes.com': 'nytimes.com', 'feed.infoq.com': 'infoq.com', 'importai.substack.com': 'importai.substack.com' }[d] ?? d;
  if (!KNOWN.has(f.publisher)) KNOWN.set(f.publisher, f);
}

export const usable = (url) => isHttp(url) && !NOT_ARTICLES.test(new URL(url).hostname.toLowerCase()) && new URL(url).pathname.length > 1;

/** An article we only know about because somebody linked to it. */
export function linkedArticle({ url, title, text = '', published, via, siteName }) {
  const publisher = domainOf(url);
  const k = KNOWN.get(publisher);
  return {
    key: urlKey(url), url: cleanUrl(url), title: toText(title).replace(/\s+/g, ' '), text: clip(toText(text), 900),
    publisher, name: k?.name ?? siteName ?? publisher, cat: k && k.cat !== 'general' ? k.cat : null, weight: k?.weight ?? 0.4,
    primary: k?.primary ?? false, paywall: PAYWALLED.test(publisher), published, feed: false, via,
  };
}

async function readFeed(src, state) {
  const res = await fetchText(src.url, { validators: state.validators[src.id], timeout: 12000 });
  if (res.notModified) return [];
  let entries;
  if (src.type === 'anthropic') entries = anthropicNews(res.text);
  else entries = parseFeed(res.text).slice(0, 60);
  if (!entries.length) throw new Error('no entries parsed');
  state.validators[src.id] = res.validators;
  const seenBefore = state.seenSources[src.id];
  state.seenSources[src.id] = true;
  const now = Date.now();
  if (src.release) entries = entries.flatMap((e) => finalRelease(e, src.release));
  return entries
    .filter((e) => usable(e.url) && e.title)
    .map((e) => ({
      key: urlKey(e.url), url: cleanUrl(e.url), title: e.title, text: clip(e.text, 900),
      publisher: src.publisher, name: src.name, cat: src.cat === 'general' ? null : src.cat, weight: src.weight,
      primary: !!src.primary, paywall: !!src.paywall, person: src.person,
      // Undated pages: whatever is there on the first visit is old; whatever appears later is new.
      published: e.published ? Math.min(e.published, now) : seenBefore ? now : 0,
      kind: src.release ? 'release' : undefined, feed: true, scheduled: e.published > now + HOUR,
    }))
    .filter((a) => !a.scheduled);
}

/** Keep final x.y.0 (or x.y) versions only: no patches, alphas, nightlies or CI tags. */
function finalRelease(e, product) {
  const v = /^\D{0,20}?v?(\d+\.\d+(?:\.\d+)?)(?![\w.]*(?:a|b|rc|alpha|beta|dev)\d*)(?=$|[\s:(,])/i.exec(e.title)?.[1];
  if (!v || /alpha|beta|\brc\b|-rc|preview|stable|longterm|next|canary|\bapi\b|\bclient\b/i.test(e.title) || /^\d+\.\d+\.[1-9]/.test(v)) return [];
  return [{ ...e, title: `${product} ${v} released` }];
}

function anthropicNews(html) {
  const bySlug = new Map();
  for (const [, path, inner] of html.matchAll(/<a\b[^>]*?href="(\/news\/[a-z0-9-]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const e = bySlug.get(path) ?? { url: `https://www.anthropic.com${path}`, title: '', text: '', published: null, html: '' };
    e.title ||= toText(/<h\d[^>]*>([\s\S]*?)<\/h\d>/.exec(inner)?.[1] ?? '');
    e.text ||= toText(/<p\b[^>]*>([\s\S]*?)<\/p>/.exec(inner)?.[1] ?? '');
    const when = Date.parse(toText(/<time[^>]*>([\s\S]*?)<\/time>/.exec(inner)?.[1] ?? ''));
    if (when) e.published = when;
    if (when && !e.title) {
      const spans = [...inner.matchAll(/<span\b[^>]*>([^<]{12,})<\/span>/g)].map((m) => toText(m[1]));
      e.title = spans.at(-1) ?? '';
    }
    bySlug.set(path, e);
  }
  return [...bySlug.values()].filter((e) => e.title);
}

const radars = {
  async techmeme() {
    const { text } = await fetchText(RADARS.techmeme);
    const out = { articles: [], signals: [] };
    parseFeed(text).forEach((e, rank) => {
      const html = decodeEntities(e.html);
      const url = /<B>\s*<A HREF="([^"]+)"/i.exec(html)?.[1];
      const title = e.title.replace(/\s*\([^()]*\/[^()]*\)\s*$/, '');
      const byline = /\(([^()]*\/[^()]*)\)\s*$/.exec(e.title)?.[1];
      if (url && usable(url)) {
        out.articles.push(linkedArticle({ url, title, text: e.text.split(/\s—\s/).slice(1).join(' — '), published: e.published, via: 'techmeme', siteName: byline?.split('/').pop().trim() }));
        out.signals.push({ platform: 'techmeme', key: urlKey(url), value: 1, rank, at: e.published });
      } else out.signals.push({ platform: 'techmeme', title, value: 1, rank, at: e.published });
    });
    return out;
  },

  async googleNews() {
    const { text } = await fetchText(RADARS.googleNews);
    const signals = parseFeed(text).map((e, rank) => {
      const html = decodeEntities(e.html);
      const rows = [...html.matchAll(/<a [^>]*>([\s\S]*?)<\/a>[\s\S]*?<font[^>]*>([\s\S]*?)<\/font>/g)].map((m) => ({ title: toText(m[1]), outlet: toText(m[2]) }));
      return { platform: 'gnews', title: e.title.replace(/ - [^-]+$/, ''), alt: rows.map((r) => r.title), outlets: [...new Set(rows.map((r) => r.outlet))], value: rows.length, rank, at: e.published };
    });
    return { articles: [], signals: signals.filter((s) => s.outlets.length >= 2) };
  },

  async hackerNews() {
    const { json } = await fetchJson(RADARS.hackerNews);
    const out = { articles: [], signals: [] };
    for (const h of json.hits) {
      if (!h.url || !usable(h.url)) continue;
      const at = h.created_at_i * 1000;
      out.articles.push(linkedArticle({ url: h.url, title: h.title, published: at, via: 'hn' }));
      out.signals.push({ platform: 'hn', key: urlKey(h.url), value: h.points, comments: h.num_comments, at, link: `https://news.ycombinator.com/item?id=${h.objectID}` });
    }
    return out;
  },

  async lobsters() {
    const { json } = await fetchJson(RADARS.lobsters);
    const out = { articles: [], signals: [] };
    for (const h of json) {
      if (!h.url || !usable(h.url)) continue;
      const at = Date.parse(h.created_at);
      out.articles.push(linkedArticle({ url: h.url, title: h.title, text: h.description, published: at, via: 'lobsters' }));
      out.signals.push({ platform: 'lobsters', key: urlKey(h.url), value: h.score, comments: h.comment_count, at, link: h.short_id_url ?? h.comments_url });
    }
    return out;
  },

  async hfPapers() {
    const { json } = await fetchJson(RADARS.hfPapers);
    const out = { articles: [], signals: [] };
    for (const { paper } of json) {
      const url = `https://huggingface.co/papers/${paper.id}`;
      const at = Date.parse(paper.submittedOnDailyAt ?? paper.publishedAt);
      out.articles.push({ ...linkedArticle({ url, title: paper.title, text: paper.ai_summary ?? paper.summary, published: at, via: 'hf' }), cat: 'ai', name: 'Hugging Face Papers', weight: 0.45, primary: true, kind: 'paper' });
      out.signals.push({ platform: 'hf', key: urlKey(url), value: paper.upvotes ?? 0, at, link: url });
    }
    return out;
  },

  async kev() {
    const { json } = await fetchJson(RADARS.kev);
    const since = Date.now() - 10 * 24 * HOUR;
    return {
      articles: [],
      signals: json.vulnerabilities
        .filter((v) => Date.parse(v.dateAdded) > since)
        .map((v) => ({ platform: 'kev', cve: v.cveID, value: 1, at: Date.parse(v.dateAdded), due: v.dueDate, vendor: v.vendorProject, product: v.product, name: v.vulnerabilityName, text: v.shortDescription, ransomware: v.knownRansomwareCampaignUse === 'Known' })),
    };
  },
};

const lasted = (from, to) => {
  const m = Math.round((to - from) / 6e4);
  return m < 90 ? `${m} minutes` : `${Math.round(m / 60)} hours`;
};

/** A provider's own report of a serious incident: still going on, or at least half an hour long. */
export function outage({ provider, title, detail = '', parts = [], url, start, end }, now = Date.now()) {
  if (!start || now - start > 7 * 24 * HOUR || (end && end - start < HOUR / 2)) return [];
  const affected = parts.length ? ` Affected: ${parts.slice(0, 5).join(', ')}.` : '';
  return [{
    key: urlKey(url), url, title: `${provider} incident: ${toText(title)}`,
    text: clip(`${end ? `Resolved after ${lasted(start, end)}.` : 'Not resolved at the last check.'}${affected} ${toText(detail)}`.trim(), 900),
    publisher: domainOf(url), name: `${provider} status`, cat: 'cloud', weight: 0.6, primary: true, paywall: false, published: start, kind: 'outage', feed: true,
  }];
}

async function statusPage(provider, host) {
  const { json } = await fetchJson(`https://${host}/api/v2/incidents.json`, { timeout: 10000 });
  return json.incidents.filter((i) => i.impact === 'major' || i.impact === 'critical').flatMap((i) => outage({
    provider, title: i.name, url: `https://${host}/incidents/${i.id}`, parts: (i.components ?? []).map((c) => c.name),
    detail: (i.incident_updates ?? []).map((u) => u.body ?? '').sort((a, b) => b.length - a.length)[0],
    start: Date.parse(i.created_at), end: Date.parse(i.resolved_at) || null,
  }));
}

const cloudStatus = {
  async aws() {
    return parseFeed((await fetchText(CLOUD_STATUS.aws)).text).filter((e) => /^service (disruption|degradation)/i.test(e.title)).flatMap((e) =>
      outage({ provider: 'AWS', title: e.title.replace(/^[^:]*:\s*/, ''), detail: e.text, url: `https://health.aws.amazon.com/health/status?id=${e.published}`, start: e.published }));
  },
  async azure() {
    return parseFeed((await fetchText(CLOUD_STATUS.azure)).text).flatMap((e) =>
      outage({ provider: 'Azure', title: e.title, detail: e.text, url: `https://azure.status.microsoft/en-us/status?id=${e.published}`, start: e.published }));
  },
  async gcp() {
    const { json } = await fetchJson(CLOUD_STATUS.gcp);
    return json.filter((i) => /DISRUPTION|OUTAGE/.test(i.status_impact)).flatMap((i) => outage({
      provider: 'Google Cloud', title: i.service_name === 'Multiple Products' ? 'multiple products affected' : `${i.service_name} affected`, detail: i.external_desc,
      url: `https://status.cloud.google.com/${i.uri}`, start: Date.parse(i.begin), end: Date.parse(i.end) || null,
    }));
  },
};

async function mastodonTrends(host) {
  const { json } = await fetchJson(`https://${host}/api/v1/trends/links?limit=20`);
  const out = { articles: [], signals: [] };
  for (const l of json) {
    if (!usable(l.url)) continue;
    const people = l.history.slice(0, 2).reduce((s, d) => s + Number(d.accounts), 0);
    const at = Date.parse(l.published_at) || Date.now();
    out.articles.push(linkedArticle({ url: l.url, title: l.title, text: l.description, published: at, via: 'mastodon', siteName: l.provider_name || undefined }));
    out.signals.push({ platform: 'mastodon', key: urlKey(l.url), value: people, at });
  }
  return out;
}

const postLinks = (rec, embed) => {
  const facets = (rec.facets ?? []).flatMap((x) => x.features).filter((x) => x.$type?.endsWith('#link')).map((x) => x.uri);
  const ext = embed?.external ?? embed?.media?.external;
  return { ext, urls: [...new Set([ext?.uri, ...facets].filter(isHttp))].filter(usable) };
};

async function blueskyAccount(acc) {
  const { json } = await fetchJson(
    `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${acc.handle}&limit=30&filter=posts_no_replies`,
    { gapMs: 40, timeout: 10000 },
  );
  const out = { articles: [], signals: [] };
  const own = json.feed.filter((x) => !x.reason).map((x) => x.post.likeCount + 2 * x.post.repostCount).sort((a, b) => a - b);
  const usual = Math.max(5, own[Math.floor(own.length / 2)] ?? 5);
  for (const { post, reason } of json.feed) {
    const at = Date.parse(reason?.indexedAt ?? post.indexedAt);
    if (Date.now() - at > 72 * HOUR) continue;
    const engagement = post.likeCount + 2 * post.repostCount;
    const { ext, urls } = postLinks(post.record, post.embed);
    const base = { platform: 'bluesky', person: acc.person, who: acc.name, weight: acc.weight, outlet: !!acc.outlet, value: engagement, lift: reason ? 1 : engagement / usual, boost: !!reason, at, link: `https://bsky.app/profile/${post.author.handle}/post/${post.uri.split('/').pop()}` };
    for (const url of urls.slice(0, 2)) {
      if (ext && url === ext.uri && ext.title) out.articles.push(linkedArticle({ url, title: ext.title, text: ext.description, published: Date.parse(post.indexedAt), via: 'bluesky' }));
      out.signals.push({ ...base, key: urlKey(url) });
    }
    if (!urls.length && post.record.text?.length > 60) out.signals.push({ ...base, title: post.record.text.slice(0, 400), loose: true });
  }
  return out;
}

async function mastodonAccount(acc) {
  const { json } = await fetchJson(`https://${acc.host}/api/v1/accounts/${acc.id}/statuses?exclude_replies=true&limit=20`, { gapMs: 120, timeout: 10000 });
  const out = { articles: [], signals: [] };
  for (const s of json) {
    const p = s.reblog ?? s;
    const at = Date.parse(s.created_at);
    if (Date.now() - at > 72 * HOUR) continue;
    const engagement = p.favourites_count + 2 * p.reblogs_count;
    const base = { platform: 'mastodon-voice', person: acc.person, who: acc.name, weight: acc.weight, value: engagement, lift: 1, boost: !!s.reblog, at, link: p.url };
    const links = [p.card?.url, ...[...(p.content ?? '').matchAll(/<a [^>]*href="([^"]+)"(?![^>]*(?:mention|hashtag))[^>]*>/g)].map((x) => decodeEntities(x[1]))].filter(isHttp).filter(usable);
    const uniq = [...new Map(links.map((u) => [urlKey(u), u])).values()].slice(0, 2);
    for (const url of uniq) {
      if (p.card && url === p.card.url && p.card.title) out.articles.push(linkedArticle({ url, title: p.card.title, text: p.card.description, published: Date.parse(p.created_at), via: 'mastodon', siteName: p.card.provider_name || undefined }));
      out.signals.push({ ...base, key: urlKey(url) });
    }
    const text = toText(p.content);
    if (!uniq.length && text.length > 60) out.signals.push({ ...base, title: text.slice(0, 400), loose: true });
  }
  return out;
}

/** Fetch everything. Failures are reported per source and never abort the run. */
export async function collect(state) {
  // After an edit to the sources, read every feed in full once so the new settings take effect.
  const setup = createHash('sha1').update(JSON.stringify(FEEDS)).digest('hex');
  if (state.setup !== setup) state.validators = {};
  state.setup = setup;
  state.seenSources ??= {};
  const jobs = [
    ...FEEDS.map((s) => ({ id: s.id, name: s.name, group: 'feed', run: async () => ({ articles: await readFeed(s, state), signals: [] }) })),
    ...Object.entries(radars).map(([id, run]) => ({ id, name: id, group: 'radar', run })),
    ...RADARS.mastodonTrends.map((h) => ({ id: `trends:${h}`, name: `Mastodon trends (${h})`, group: 'radar', run: () => mastodonTrends(h) })),
    ...Object.entries(STATUS_PAGES).map(([p, h]) => ({ id: `status:${h}`, name: `${p} status`, group: 'status', run: async () => ({ articles: await statusPage(p, h), signals: [] }) })),
    ...Object.entries(cloudStatus).map(([id, run]) => ({ id: `status:${id}`, name: `${id} status`, group: 'status', run: async () => ({ articles: await run(), signals: [] }) })),
    ...BLUESKY.map((a) => ({ id: `bsky:${a.handle}`, name: `${a.name} on Bluesky`, group: 'account', run: () => blueskyAccount(a) })),
    ...MASTODON.map((a) => ({ id: `masto:${a.host}/${a.id}`, name: `${a.name} on Mastodon`, group: 'account', run: () => mastodonAccount(a) })),
  ];
  const results = await mapLimit(jobs, 40, (j) => j.run());
  const articles = [], signals = [], health = [];
  results.forEach((r, i) => {
    const { id, name, group } = jobs[i];
    if (r.ok) {
      articles.push(...r.value.articles);
      signals.push(...r.value.signals);
    }
    health.push({ id, name, group, ok: r.ok, count: r.ok ? r.value.articles.length + r.value.signals.length : 0, error: r.ok ? undefined : `${r.error.message}${r.error.cause?.code ? ` (${r.error.cause.code})` : ''}` });
  });
  return { articles, signals, health };
}
