import { $, HOUR, el, link, store, getJson, FIELDS, fieldName, plural, readAt, summary, sources, cveLinks } from './common.js';

// "New" means it reached the page after your previous visit ended. A visit ends after 30 idle minutes.
const visit = store.get('visit', { since: 0, active: 0 });
if (visit.active && Date.now() - visit.active > HOUR / 2) visit.since = visit.active;
const touch = () => { visit.active = Date.now(); store.set('visit', visit); };

let feed = null;
let waiting = null;
let field = store.get('field', 'all');
let onlyNew = false;

const isNew = (s) => visit.since > 0 && s.shown > visit.since;

function ago(t) {
  const h = (Date.now() - t) / HOUR;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 24) return `${Math.round(h)} h`;
  if (h < 48) return 'Yesterday';
  return new Date(t).toLocaleDateString(undefined, { weekday: 'long' });
}
const time = (t) => el('time', { class: 'when', datetime: new Date(t).toISOString(), title: new Date(t).toLocaleString() }, ago(t));

function evidence(s) {
  const bits = [];
  if (s.outlets > 1) bits.push(plural(s.outlets, 'outlet'));
  if (s.hn?.points >= 20) bits.push(`${s.hn.points.toLocaleString()} points on Hacker News`);
  else if (s.lobsters?.points >= 10) bits.push(`${s.lobsters.points} points on Lobsters`);
  if (s.voices.length) bits.push(s.voices.length === 1 ? `shared by ${s.voices[0].name}` : `shared by ${s.voices[0].name} and ${plural(s.voices.length - 1, 'other')}`);
  if (s.kev) bits.push('confirmed exploited');
  if (s.paper && s.upvotes) bits.push(plural(s.upvotes, 'upvote'));
  if (!bits.length && s.techmeme) bits.push('featured on Techmeme');
  if (!bits.length && s.mastodon >= 20) bits.push(`shared by ${s.mastodon} people on Mastodon`);
  return bits;
}

function more(s) {
  const text = evidence(s).join(', ');
  return sources(s, text && text[0].toUpperCase() + text.slice(1), [
    s.lobsters && el('li', {}, el('b', {}, 'Lobsters'), ' ', link(s.lobsters.link, plural(s.lobsters.comments ?? 0, 'comment'))),
    ...s.voices.map((v) => el('li', {}, el('b', {}, v.name), ' ', link(v.link, 'see post'))),
  ]);
}

const entry = (s) => el('article', { class: isNew(s) && 'is-new' }, time(s.first), el('div', {}, el('h3', {}, link(s.url, s.title)), summary(s), readAt(s), more(s)));

const catchUp = (s) => el('details', { class: `catch${isNew(s) ? ' is-new' : ''}`, 'data-key': `catch-${s.id}` },
  el('summary', {}, time(s.first), el('span', {}, s.title)), el('div', {}, summary(s), readAt(s), more(s)));

function exploitedRow(g) {
  const days = Math.ceil((Date.parse(`${g.due}T23:59:59`) - Date.now()) / (24 * HOUR));
  const due = new Date(`${g.due}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return el('div', { class: 'row' }, time(g.at + 17 * HOUR > Date.now() ? Date.now() - HOUR : g.at + 17 * HOUR),
    el('div', {}, el('strong', { title: g.text }, g.product), g.ransomware && ' used in ransomware attacks',
      el('span', { class: 'cves' }, cveLinks(g.cves.slice(0, 4)), g.cves.length > 4 && `and ${g.cves.length - 4} more`)),
    el('em', { class: days <= 3 && 'soon' }, days < 0 ? `was due ${due}` : `patch by ${due}`));
}

function section(cls, title, note, kids, rows = false) {
  if (!kids.length) return null;
  return el('section', { class: cls }, el('h2', {}, title, note && el('small', {}, note)), rows ? el('div', { class: 'rows' }, kids) : kids);
}

function render() {
  const open = new Set([...document.querySelectorAll('details[open][data-key]')].map((d) => d.dataset.key));
  const inField = (s) => field === 'all' || s.category === field;
  const list = feed.stories.filter((s) => inField(s) && (!onlyNew || isNew(s)));
  const of = (st) => list.filter((s) => s.status === st);

  $('filters').replaceChildren(...FIELDS.map((f) => {
    const [id] = f;
    const n = feed.stories.filter((s) => s.status !== 'earlier' && (id === 'all' || s.category === id)).length;
    return el('button', { 'aria-pressed': String(field === id), onclick: () => { field = id; store.set('field', id); render(); scrollTo(0, 0); } }, fieldName(f), el('span', {}, n));
  }));

  const fresh = feed.stories.filter((s) => isNew(s) && inField(s)).length;
  $('new').hidden = !fresh && !onlyNew;
  $('new-text').textContent = `${fresh ? plural(fresh, 'story', 'stories') : 'Nothing'} new since your last visit.`;
  $('new-only').textContent = onlyNew ? 'Show everything' : 'Show only new';
  $('new-only').setAttribute('aria-pressed', String(onlyNew));

  const exploited = !onlyNew && (field === 'all' || field === 'security') ? feed.exploited : [];
  const parts = [
    section('breaking', 'Breaking', '', of('breaking').map(entry)),
    section('trending', 'Trending', '', of('trending').map(entry)),
    section('radar', 'On the radar', 'quieter, but worth knowing', of('radar').map(entry)),
    section('exploited', 'Exploited in the wild', 'added to CISA’s catalog this week, with its patch deadlines', exploited.map(exploitedRow), true),
    section('earlier', 'Earlier this week', 'in case you missed it', of('earlier').sort((a, b) => b.first - a.first).map(catchUp), true),
  ].filter(Boolean);
  $('edition').replaceChildren(...(parts.length ? parts : [el('p', { class: 'empty' }, onlyNew ? 'You are all caught up.' : 'Nothing in this field stands out right now. Check back in a little while.')]));
  for (const d of document.querySelectorAll('details[data-key]')) if (open.has(d.dataset.key)) d.open = true;

  $('foot').hidden = false;
  const bad = feed.failing;
  $('health').firstElementChild.textContent = `${feed.stats.reachable} of ${feed.stats.sources} sources answered at the last check`;
  $('health').lastElementChild.replaceChildren(...(bad.length ? bad.map((f) => el('li', {}, `${f.name}: ${f.error}`)) : [el('li', {}, 'All of them.')]));
  status();
}

function status(offline) {
  if (!feed) return;
  const mins = Math.round((Date.now() - feed.generated) / 60000);
  const when = mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : `${plural(Math.round(mins / 60), 'hour')} ago`;
  $('status').textContent = offline ? `Updated ${when}. Could not check for anything newer.`
    : feed.error ? `Updated ${when}. The last check failed; trying again soon.`
    : mins > 90 ? `Updated ${when}. Updates are running late.`
    : `Updated ${when} from ${feed.stats.articles.toLocaleString()} articles`;
}

const signature = (f) => f.stories.map((s) => `${s.id}${s.status}${s.title}`).join('|');

async function load() {
  let next;
  try {
    next = await getJson('feed.json');
  } catch {
    if (feed) status(true);
    else $('status').textContent = 'The news could not be loaded. Reload to try again.';
    return;
  }
  if (next.empty) {
    $('status').textContent = next.error ? `The first check failed: ${next.error}` : 'Reading the sources for the first time. This takes about ten seconds.';
    setTimeout(load, 2500);
    return;
  }
  const added = feed ? next.stories.filter((s) => s.status !== 'earlier' && !feed.stories.some((o) => o.id === s.id)).length : 0;
  // Never move the page under someone who is reading: offer the update instead.
  if (feed && added && scrollY > 240) {
    waiting = next;
    $('fresh').textContent = plural(added, 'new story', 'new stories');
    $('fresh').hidden = false;
    return;
  }
  const changed = !feed || signature(feed) !== signature(next);
  feed = next;
  if (changed || scrollY < 240) render();
  else status();
}

$('fresh').onclick = () => { feed = waiting; $('fresh').hidden = true; render(); scrollTo(0, 0); };
$('new-only').onclick = () => { onlyNew = !onlyNew; render(); };
$('new-clear').onclick = () => { visit.since = Date.now(); onlyNew = false; touch(); render(); };

await load();
touch();
setInterval(() => { if (!document.hidden) { touch(); load(); } }, 60_000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return touch();
  if (Date.now() - visit.active > HOUR / 2) visit.since = visit.active;
  load().then(touch);
});
