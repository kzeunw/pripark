import { $, el, getJson, FIELDS, fieldName, plural, readAt, summary, sources, cveLinks } from './common.js';

const PAGE = 150; // rows drawn at a time
const LABEL = { breaking: 'Breaking', trending: 'Trending', radar: 'Radar', exploited: 'Exploited', earlier: 'Noted' };

let index;
const loaded = new Map(); // month id -> entries
let field = 'all';
let month = '';
let words = [];
let limit = PAGE;
let turn = 0;

const monthName = (id) => new Date(`${id}-15T12:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const dayName = (t) => new Date(t).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

async function need(id) {
  if (loaded.has(id)) return;
  const entries = await getJson(`archive/${id}.json`);
  for (const e of entries) e.hay = [e.title, e.summary, e.why, e.source, ...(e.cves ?? []), ...e.links.map((l) => `${l.name} ${l.title}`)].join(' ').toLowerCase();
  loaded.set(id, entries);
}

const matches = (e) => (field === 'all' || e.category === field) && words.every((w) => e.hay.includes(w));

function row(e) {
  const label = [e.outlets > 1 && plural(e.outlets, 'outlet'), e.hn?.points >= 20 && `${e.hn.points.toLocaleString()} points on Hacker News`].filter(Boolean).join(', ');
  return el('details', { class: 'catch' },
    el('summary', {}, el('span', { class: `when ${e.status}` }, LABEL[e.status] ?? ''), el('span', {}, e.title)),
    el('div', {}, summary(e), e.cves && el('p', { class: 'cves' }, cveLinks(e.cves)), readAt(e), sources(e, label)));
}

async function show() {
  const mine = ++turn;
  const scope = index.months.map((m) => m.id).filter((id) => !month || id === month);
  const hits = [];
  let next = 0;
  // Read months newest first and stop as soon as there is a full screen of matches.
  while (next < scope.length && hits.length < limit + 1) {
    if (!loaded.has(scope[next])) $('status').textContent = `Reading ${monthName(scope[next])}…`;
    await need(scope[next]);
    if (mine !== turn) return; // a newer search replaced this one
    hits.push(...loaded.get(scope[next++]).filter(matches));
  }
  const complete = next === scope.length;
  const drawn = hits.slice(0, limit);

  const days = new Map();
  for (const e of drawn) {
    const d = dayName(e.shown);
    days.set(d, [...(days.get(d) ?? []), e]);
  }
  $('list').replaceChildren(...(drawn.length
    ? [...days].map(([d, list]) => el('section', {}, el('h2', {}, d), el('div', { class: 'rows' }, list.map(row))))
    : [el('p', { class: 'empty' }, 'No past entry matches that. Try fewer or shorter words.')]));

  const filtered = words.length || field !== 'all' || month;
  $('status').textContent = !filtered ? plural(index.total, 'entry', 'entries')
    : `${hits.length.toLocaleString()}${complete ? '' : '+'} of ${plural(index.total, 'entry', 'entries')}`;
  $('older').hidden = complete && hits.length <= limit;
  $('older-go').textContent = 'Show older entries';

  $('filters').replaceChildren(...FIELDS.map((f) =>
    el('button', { 'aria-pressed': String(field === f[0]), onclick: () => { field = f[0]; reset(); } }, fieldName(f))));
}

const fail = () => { $('status').textContent = 'The archive could not be loaded. Reload to try again.'; };
function reset() {
  limit = PAGE;
  show().catch(fail);
}

let timer;
$('q').oninput = () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    words = $('q').value.toLowerCase().split(/\s+/).filter(Boolean);
    reset();
  }, 180);
};
$('month').onchange = () => { month = $('month').value; reset(); };
$('older-go').onclick = () => { limit += PAGE; show().catch(fail); };

try {
  index = await getJson('archive/index.json');
  $('month').append(el('option', { value: '' }, 'All months'), ...index.months.map((m) => el('option', { value: m.id }, monthName(m.id))));
  await show();
} catch {
  fail();
}
