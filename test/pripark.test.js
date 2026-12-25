import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, toText } from '../src/feed.js';
import { urlKey, cleanUrl, newsiness, isRelease, isHttp } from '../src/text.js';
import { cluster, attachSignals } from '../src/cluster.js';
import { scoreStory, pickMain, onset } from '../src/score.js';
import { trimToSentences, cleanLead } from '../src/summary.js';
import { applyEdits, validate } from '../src/desk.js';
import { assignIds, remember, exploitedList } from '../src/pipeline.js';
import { usable, outage } from '../src/collect.js';

const NOW = Date.now();
const H = 36e5;
let n = 0;
const art = (title, o = {}) => {
  const publisher = o.publisher ?? `site${++n}.com`;
  return { key: `${publisher}/${title}`, url: `https://${publisher}/a`, title, text: '', publisher, name: publisher, cat: null, weight: 0.7, feed: true, published: NOW - 2 * H, ...o };
};
const stories = (articles, signals = []) => {
  const { clusters, index } = cluster(articles);
  attachSignals(clusters, index, signals);
  return clusters.map((c) => ({ c, s: scoreStory(c, NOW), main: pickMain(c) }));
};
// Background documents so that word rarity is realistic.
const filler = () => ['Quarterly earnings beat estimates at retailer', 'New telescope images distant galaxy', 'City council approves bicycle lanes', 'Researchers map ocean floor currents', 'Football club signs young striker', 'Volcano erupts near remote island', 'Museum reopens after long renovation', 'Farmers adopt drought resistant wheat']
  .map((t) => art(t, { published: NOW - 100 * H }));

test('parses RSS and Atom, including CDATA, entities and alternate links', () => {
  const rss = parseFeed('<rss><channel><item><title><![CDATA[A &amp; B]]></title><link>https://x.com/1</link><description>&lt;p&gt;Hi &lt;b&gt;there&lt;/b&gt;&lt;/p&gt;</description><pubDate>Thu, 24 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>');
  assert.equal(rss[0].title, 'A & B');
  assert.equal(rss[0].text, 'Hi there');
  assert.equal(rss[0].published, Date.UTC(2026, 11, 24, 10));
  const atom = parseFeed('<feed><entry><title>T</title><link rel="self" href="https://a.com/self"/><link rel="alternate" href="https://a.com/post?a=1&amp;b=2"/><updated>2026-12-24T10:00:00Z</updated></entry></feed>');
  assert.equal(atom[0].url, 'https://a.com/post?a=1&b=2');
});

test('feed markup can never survive as HTML', () => {
  assert.equal(toText('<script>alert(1)</script><p>ok</p>'), 'ok');
  assert.equal(isHttp('javascript:alert(1)'), false);
  assert.equal(usable('javascript:alert(1)'), false);
});

test('one page has one identity', () => {
  assert.equal(urlKey('https://www.a.com/x/?utm_source=t#top'), urlKey('http://a.com/x'));
  assert.equal(urlKey('https://arxiv.org/pdf/2612.39608v2.pdf'), urlKey('https://huggingface.co/papers/2612.39608'));
  assert.notEqual(urlKey('https://news.example/item?id=1'), urlKey('https://news.example/item?id=2'));
  assert.equal(cleanUrl('https://a.com/x?utm_medium=rss&id=4'), 'https://a.com/x?id=4');
});

test('groups reports of one event and keeps different events apart', () => {
  const s = stories([
    ...filler(),
    art('Dutch court bans sales of Meta glasses'),
    art('Meta ordered to stop selling smart glasses in the Netherlands', { text: 'A Dutch court ruled Meta must halt sales of its smart glasses.' }),
    art('Dutch court orders Meta to halt sales of smart glasses'),
    art('Meta releases new Llama model for coding'),
  ]);
  assert.equal(s.find((x) => x.c.members.some((m) => /Dutch court bans/.test(m.a.title))).c.members.length, 3);
  assert.equal(s.find((x) => /Llama/.test(x.main.title)).c.members.length, 1);
});

test('fast, wide coverage is breaking; the same story days later is not', () => {
  const make = (at) => Array.from({ length: 7 }, (_, i) => art('Critical OpenSSL zero-day exploited in the wild', { cat: 'security', published: at + i * 6e5 }));
  const status = (arts) => stories([...filler(), ...arts]).find((x) => x.c.members.length === 7).s.status;
  assert.equal(status(make(NOW - 4 * H)), 'breaking');
  assert.equal(status(make(NOW - 90 * H)), 'earlier');
});

test('an old opinion piece cannot backdate a breaking story', () => {
  const burst = [12, 11.4, 10.8, 9.6].map((h) => NOW - h * H);
  assert.equal(onset([NOW - 34 * H, ...burst]), burst[0]);
  assert.equal(onset([NOW - 34 * H, NOW - 2 * H]), NOW - 34 * H);
});

test('an exploited flaw reaches the page with a single quiet source', () => {
  const a = art('Flaw in obscure server', { text: 'Tracked as CVE-2026-11111.', cat: 'security', weight: 0.5, published: NOW - 20 * H });
  const s = stories([...filler(), a], [{ platform: 'kev', cve: 'CVE-2026-11111', value: 1, at: NOW }]).find((x) => x.main === a).s;
  assert.ok(['radar', 'trending'].includes(s.status), s.status);
  assert.equal(s.cat, 'security');
});

test('a serious outage reaches Cloud on its own; short or old ones do not', () => {
  const o = { provider: 'Cloudflare', title: 'Elevated errors in Europe', url: 'https://www.cloudflarestatus.com/incidents/x1' };
  const [a] = outage({ ...o, start: NOW - 3 * H, end: null }, NOW);
  const s = stories([...filler(), a]).find((x) => x.main === a).s;
  assert.deepEqual([s.status, s.cat], ['radar', 'cloud']);
  assert.match(outage({ ...o, start: NOW - 3 * H, end: NOW - H }, NOW)[0].text, /^Resolved after 2 hours/);
  assert.equal(outage({ ...o, start: NOW - H, end: NOW - H + 6e5 }, NOW).length, 0);
  assert.equal(outage({ ...o, start: NOW - 300 * H, end: null }, NOW).length, 0);
});

test('infrastructure news is Cloud, but a breach at a cloud company is Security', () => {
  const cat = (title, c) => { const a = art(title, { cat: c }); return stories([...filler(), a]).find((x) => x.main === a).s.cat; };
  assert.equal(cat('Kubernetes drops support for old container runtimes', 'cloud'), 'cloud');
  assert.equal(cat('ScyllaDB Cloud breach exposes customer data', 'security'), 'security');
  assert.equal(cat('Rust compiler gets faster builds', 'dev'), 'dev');
});

test('AWS announcements are articles; Amazon shop pages are not', () => {
  assert.equal(usable('https://aws.amazon.com/blogs/aws/x'), true);
  assert.equal(usable('https://www.amazon.com/dp/B0'), false);
});

test('one person posting on two networks is one voice', () => {
  const a = art('Major Linux kernel release', { cat: 'dev' });
  const v = (platform) => ({ platform, person: 'p1', who: 'P', weight: 0.9, key: a.key, value: 5, lift: 1, at: NOW });
  assert.equal(stories([...filler(), a], [v('bluesky'), v('mastodon-voice')]).find((x) => x.main === a).s.voices.length, 1);
});

test('shopping posts and marketing are held back', () => {
  assert.ok(newsiness('Best laptop deals for Christmas') < 0.3);
  assert.ok(newsiness('EcoFlow Titan 5000 Plus Review: Worth It?') < 0.3);
  assert.equal(newsiness('Backdoor found in anacron'), 1);
});

test('recognises releases but not patches', () => {
  assert.ok(isRelease('Announcing Rust 1.101.0'));
  assert.ok(isRelease('Pgpool-II 4.8.0 released.'));
  assert.ok(!isRelease('Announcing Rust 1.101.1'));
});

test('the main link avoids paywalls when there is a real alternative', () => {
  const s = stories([...filler(), art('Chipmaker Foo acquires Bar for $5 billion', { weight: 0.85, paywall: true }), art('Chipmaker Foo acquires Bar in $5 billion deal', { weight: 0.7, publisher: 'open.example' })]);
  assert.equal(s.find((x) => x.c.members.length === 2).main.publisher, 'open.example');
});

test('summaries keep version numbers and abbreviations intact', () => {
  const t = 'Versions 2.3-46 through 2.3-53 are affected. The U.S. agency issued a warning on Monday.';
  assert.equal(trimToSentences(t), t);
  assert.ok(trimToSentences('word '.repeat(200)).length <= 331);
  assert.equal(cleanLead('Real news here. The post Real news appeared first on Site.'), 'Real news here.');
});

test('a story keeps its id as coverage grows', () => {
  const a = art('Alpha event'), b = art('Alpha event again');
  const first = [{ members: [{ a }] }];
  const map = assignIds(first, {});
  const grown = [{ members: [{ a }, { a: b }] }];
  assignIds(grown, map);
  assert.equal(grown[0].id, first[0].id);
});

test('undated and expired articles are not remembered', () => {
  const items = {};
  remember(items, [art('Undated', { published: 0 }), art('Old', { published: NOW - 400 * H }), art('Fresh')], NOW);
  assert.deepEqual(Object.values(items).map((i) => i.title), ['Fresh']);
});

test('exploited list groups CVEs by product and keeps the earliest deadline', () => {
  const k = (cve, due) => ({ platform: 'kev', cve, vendor: 'Mitel', product: 'MiCollab', at: NOW - 24 * H, due, text: 't' });
  const [g] = exploitedList([k('CVE-2026-1', '2026-12-30'), k('CVE-2026-2', '2026-12-27')], NOW);
  assert.equal(g.cves.length, 2);
  assert.equal(g.due, '2026-12-27');
  assert.equal(g.product, 'Mitel MiCollab');
});

const feed = { stories: [
  { id: 'a', title: 'A', url: 'https://a.com/1', source: 'A', summary: 's', category: 'ai', outlets: 2, links: [{ name: 'B', title: 'B', url: 'https://b.com/1' }] },
  { id: 'b', title: 'B', url: 'https://c.com/1', source: 'C', summary: 's', category: 'ai', outlets: 1, links: [] },
] };

test('edits: only the story\'s own links are accepted, and bad edits are refused', () => {
  const { good, problems } = validate({
    a: { headline: 'H', summary: 'S', main: 'https://evil.example/x' },
    b: { headline: 'x'.repeat(200), summary: 'S' },
    zz: { headline: 'H', summary: 'S' },
  }, feed);
  assert.deepEqual(good, {});
  assert.equal(problems.length, 3);
});

test('edits: hide, merge and main-link changes apply; circular merges lose nothing', () => {
  assert.deepEqual(applyEdits(feed, { b: { mergeInto: 'a' } }).stories.map((s) => s.id), ['a']);
  assert.equal(applyEdits(feed, { a: { mergeInto: 'b' }, b: { mergeInto: 'a' } }).stories.length, 2);
  const s = applyEdits(feed, { a: { headline: 'New', summary: 'Better', main: 'https://b.com/1' } }).stories[0];
  assert.equal(s.url, 'https://b.com/1');
  assert.equal(s.links[0].url, 'https://a.com/1');
});
