import test, { beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(os.tmpdir(), 'pripark-test-'));
process.env.PRIPARK_DATA = dir;
const { archiveEdition } = await import('../src/archive.js');

const DEC = Date.UTC(2026, 11, 20), JAN = Date.UTC(2027, 0, 5);
const file = (name) => path.join(dir, 'archive', name);
const read = (name) => JSON.parse(readFileSync(file(name), 'utf8'));
const story = (id, o = {}) => ({ id, status: 'trending', category: 'ai', title: `T ${id}`, summary: 's', auto: true, url: `https://a.com/${id}`, source: 'A', first: DEC, shown: DEC, outlets: 1, links: [], ...o });
const save = (stories, exploited = [], now = DEC) => archiveEdition({ stories, exploited }, now);

beforeEach(() => rmSync(path.join(dir, 'archive'), { recursive: true, force: true }));
after(() => rmSync(dir, { recursive: true, force: true }));

test('entries stay after they leave the page, across months', () => {
  save([story('a'), story('b')]);
  const index = save([story('c', { shown: JAN, first: JAN })], [], JAN);
  assert.equal(index.total, 3);
  assert.deepEqual(index.months.map((m) => m.id), ['2027-01', '2026-12']);
  assert.deepEqual(read('2026-12.json').map((e) => e.id).sort(), ['a', 'b']);
});

test('repeat runs do not duplicate, even if a story comes back under a new id', () => {
  save([story('a')]);
  save([story('a')]);
  assert.equal(save([story('zz', { url: 'https://a.com/a?utm_source=x', shown: JAN })], [], JAN).total, 1);
});

test('keeps the highest status and never swaps a written summary for an automatic one', () => {
  save([story('a', { status: 'breaking', title: 'Written', summary: 'Good', auto: false, outlets: 9 })]);
  save([story('a', { status: 'earlier', title: 'raw', summary: 'raw', outlets: 4 })]);
  const [e] = read('2026-12.json');
  assert.deepEqual([e.status, e.title, e.summary, e.outlets], ['breaking', 'Written', 'Good', 9]);
});

test('exploited flaws are archived once and keep their first date', () => {
  const g = { id: 'kev-1', at: DEC, due: '2026-12-26', cves: ['CVE-2026-1'], text: 't', product: 'P' };
  save([], [g]);
  save([], [{ ...g, cves: ['CVE-2026-1', 'CVE-2026-2'] }], DEC + 36e5);
  const [e, ...rest] = read('2026-12.json');
  assert.equal(rest.length, 0);
  assert.equal(e.shown, DEC);
  assert.equal(e.cves.length, 2);
});

test('refuses to run on a damaged or missing archive instead of erasing it', () => {
  save([story('a')]);
  writeFileSync(file('2026-12.json'), '{ broken');
  assert.throws(() => save([story('b')]));
  assert.equal(readFileSync(file('2026-12.json'), 'utf8'), '{ broken');
  rmSync(file('2026-12.json'));
  assert.throws(() => save([story('b')]));
  writeFileSync(file('2026-12.json'), '[]');
  assert.throws(() => save([]), /shrink/);
});
