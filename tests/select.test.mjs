import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortNewestFirst, selectTop, paginate, guardShrink } from '../scripts/lib/select.mjs';

// Builds n items, newest first: id "p1" is the newest.
function items(n, topIds = []) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const day = String(28 - Math.floor((i - 1) / 1)).padStart(2, '0');
    out.push({ id: 'p' + i, date: new Date(Date.UTC(2026, 0, 1) - i * 86400000).toISOString(), isTop: topIds.includes('p' + i), _day: day });
  }
  return out;
}
const ids = (list) => list.map((x) => (x ? x.id : null));

test('items are ordered newest first whatever order they arrive in', () => {
  const shuffled = [items(4)[2], items(4)[0], items(4)[3], items(4)[1]];
  assert.deepEqual(ids(sortNewestFirst(shuffled)), ['p1', 'p2', 'p3', 'p4']);
});

test('items with the same date keep a stable order by id', () => {
  const same = [{ id: 'b', date: '2026-01-01T00:00:00Z' }, { id: 'a', date: '2026-01-01T00:00:00Z' }];
  assert.deepEqual(ids(sortNewestFirst(same)), ['a', 'b']);
});

test('with no items every one of the ten dots is empty', () => {
  assert.deepEqual(selectTop([], 10), Array(10).fill(null));
});

test('with three items the first three dots are filled and seven are empty', () => {
  const top = selectTop(items(3), 10);
  assert.deepEqual(ids(top), ['p1', 'p2', 'p3', null, null, null, null, null, null, null]);
});

test('with exactly ten items all ten are shown, tagged top or not', () => {
  const top = selectTop(items(10, ['p9']), 10);
  assert.deepEqual(ids(top), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10']);
});

test('with more than ten items the dots show the latest ten tagged top', () => {
  const tops = ['p2', 'p4', 'p6', 'p8', 'p10', 'p12', 'p14', 'p16', 'p18', 'p20', 'p22'];
  const top = selectTop(items(23, tops), 10);
  assert.deepEqual(ids(top), ['p2', 'p4', 'p6', 'p8', 'p10', 'p12', 'p14', 'p16', 'p18', 'p20']);
});

test('with more than ten items but too few tagged top, the latest others fill the gap', () => {
  const top = selectTop(items(12, ['p11', 'p12']), 10);
  // p11 and p12 are the two top posts; the eight newest others complete the ten, shown newest first.
  assert.deepEqual(ids(top), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p11', 'p12']);
});

test('the dots never hold the same item twice', () => {
  const top = selectTop(items(15, ['p1', 'p2', 'p3']), 10);
  assert.equal(new Set(ids(top)).size, 10);
});

test('twenty-three items make three pages of ten, ten and three', () => {
  const pages = paginate(items(23), 10);
  assert.deepEqual(pages.map((p) => p.length), [10, 10, 3]);
  assert.equal(pages[2][2].id, 'p23');
});

test('ten items make exactly one page', () => {
  assert.equal(paginate(items(10), 10).length, 1);
});

test('no items make no pages', () => {
  assert.deepEqual(paginate([], 10), []);
});

test('a sync that returns nothing when posts existed before is refused', () => {
  assert.equal(guardShrink({ previous: 8, next: 0 }).ok, false);
});

test('a sync that loses more than half of the posts is refused', () => {
  assert.equal(guardShrink({ previous: 10, next: 4 }).ok, false);
});

test('a sync with the same or a slightly smaller number of posts is accepted', () => {
  assert.equal(guardShrink({ previous: 10, next: 10 }).ok, true);
  assert.equal(guardShrink({ previous: 10, next: 9 }).ok, true);
});

test('the first ever sync is accepted even when it finds nothing', () => {
  assert.equal(guardShrink({ previous: 0, next: 0 }).ok, true);
});

test('a refused sync can be forced through', () => {
  assert.equal(guardShrink({ previous: 10, next: 0, force: true }).ok, true);
});
