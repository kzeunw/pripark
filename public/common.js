// Shared by both pages. Everything in the data was written by strangers: it only ever
// reaches the page as text, and only http(s) addresses become links.

export const $ = (id) => document.getElementById(id);
export const HOUR = 36e5;

export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter((k) => k != null && k !== false && k !== ''));
  return n;
}

export const link = (href, text) =>
  /^https?:\/\//i.test(href ?? '') ? el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text) : el('span', {}, text);

export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(`pripark:${k}`)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`pripark:${k}`, JSON.stringify(v)); } catch { /* private mode: nothing persists */ } },
};

export async function getJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export const FIELDS = [['all', 'All'], ['security', 'Security'], ['ai', 'AI'], ['dev', 'Engineering'], ['cloud', 'Cloud', ' & infrastructure'], ['general', 'Beyond']];
/** The second half of a long name is dropped on narrow screens. */
export const fieldName = ([, name, rest]) => [name, rest && el('i', {}, rest)];
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export const readAt = (s) => el('p', { class: 'meta' }, 'Read at ', link(s.url, s.source), s.paywall && ' (subscription)');
export const summary = (s) => [s.summary && el('p', {}, s.summary), s.why && el('p', { class: 'why' }, s.why)];
export const cveLinks = (cves) => cves.map((c) => link(`https://nvd.nist.gov/vuln/detail/${encodeURIComponent(c)}`, c));

export function sources(s, label, extra = []) {
  const rows = [
    ...s.links.map((l) => el('li', {}, el('b', {}, l.name), ' ', link(l.url, l.title))),
    s.hn && el('li', {}, el('b', {}, 'Hacker News'), ' ', link(s.hn.link, plural(s.hn.comments ?? 0, 'comment'))),
    ...extra,
  ].filter(Boolean);
  if (rows.length) return el('details', { class: 'more', 'data-key': `more-${s.id}` }, el('summary', {}, label || 'Other sources'), el('ul', {}, rows));
  return label ? el('p', { class: 'meta' }, label) : null;
}
