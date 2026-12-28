import test from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, meet, sameTasks } from '../app/js/desklink.js';
const item = (id, text, more = {}) => ({ id, text, done: false, ...more });
const task = (id, text, more = {}) => ({ id, text, done: false, day: '', completedAt: 0, ...more });
const texts = l => l.map(x => x.text + (x.done ? '*' : ''));

test('the first meeting keeps what both sides have', () => {
  const r = meet([], [item('a', 'Milk')], [task('b', 'Bread')]);
  assert.deepEqual(texts(r.items), ['Milk', 'Bread']); assert.deepEqual(texts(r.desk), ['Milk', 'Bread']);
});
test('nothing new leaves the list untouched', () => {
  const items = [item('a', 'Milk', { due: 0 })];
  const r = meet([task('a', 'Milk')], items, [task('a', 'Milk')]);
  assert.equal(r.items, items); assert.ok(sameTasks(r.desk, [task('a', 'Milk')]));
});
test('a tick on either side reaches the other', () => {
  const was = [task('a', 'Milk'), task('b', 'Bread')];
  const r = meet(was, [item('a', 'Milk', { done: true, completedAt: 5 }), item('b', 'Bread')], [task('a', 'Milk'), task('b', 'Bread', { done: true, completedAt: 7 })]);
  assert.deepEqual(texts(r.items), ['Milk*', 'Bread*']); assert.deepEqual(texts(r.desk), ['Milk*', 'Bread*']);
  assert.equal(r.items[1].completedAt, 7); assert.equal(r.desk[0].completedAt, 5);
});
test('unticking comes across and forgets when it was done', () => {
  const r = meet([task('a', 'Milk', { done: true })], [item('a', 'Milk', { done: true, completedAt: 5 })], [task('a', 'Milk')]);
  assert.equal(r.items[0].done, false); assert.ok(!('completedAt' in r.items[0]));
});
test('taking one away on either side takes it off the other', () => {
  const was = [task('a', 'Milk'), task('b', 'Bread'), task('c', 'Tea')];
  const r = meet(was, [item('b', 'Bread'), item('c', 'Tea')], [task('a', 'Milk'), task('b', 'Bread')]);
  assert.deepEqual(texts(r.items), ['Bread']); assert.deepEqual(texts(r.desk), ['Bread']);
});
test('one changed here and removed there stays', () => {
  const r = meet([task('a', 'Milk'), task('b', 'Tea')], [item('a', 'Oat milk'), item('b', 'Tea')], [task('b', 'Tea')]);
  assert.deepEqual(texts(r.desk), ['Oat milk', 'Tea']);
});
test('different changes to one task are both kept; Dingo’s words win a tie', () => {
  const r = meet([task('a', 'Milk')], [item('a', 'Oat milk')], [task('a', 'Soy milk', { done: true })]);
  assert.deepEqual(texts(r.items), ['Oat milk*']);
});
test('a line still being typed is not sent, and new ones go above it', () => {
  const r = meet([], [item('a', 'Milk'), item('x', '')], [task('b', 'Bread')]);
  assert.deepEqual(r.items.map(i => i.id), ['a', 'b', 'x']); assert.deepEqual(r.desk.map(i => i.id), ['a', 'b']);
});
test('a line emptied while retyping stays on the desktop', () => {
  const r = meet([task('a', 'Milk')], [item('a', '')], [task('a', 'Milk')]);
  assert.deepEqual(texts(r.desk), ['Milk']);
});
test('a desktop that was reset gets its tasks back', () => {
  const r = meet([task('a', 'Milk'), task('b', 'Tea')], [item('a', 'Milk'), item('b', 'Tea')], []);
  assert.deepEqual(texts(r.desk), ['Milk', 'Tea']); assert.equal(r.items.length, 2);
});
test('a lost answer changes nothing the second time', () => {
  const was = [task('a', 'Milk')], items = [item('a', 'Milk', { done: true, completedAt: 5 }), item('n', 'New')];
  const one = meet(was, items, [task('a', 'Milk')]), again = meet(was, items, one.desk);
  assert.equal(again.items, items); assert.ok(sameTasks(again.desk, one.desk));
});
test('a deadline keeps its hour when the day is the same', () => {
  const due = new Date(2027, 0, 5, 9, 30).getTime(), day = dayOf(due);
  assert.equal(day, '2027-01-05');
  const kept = meet([task('a', 'Pay', { day })], [item('a', 'Pay', { due, colour: 1 })], [task('a', 'Pay', { day, done: true })]).items[0];
  assert.equal(kept.due, due); assert.equal(kept.colour, 1);
  assert.equal(dayOf(meet([task('a', 'Pay', { day })], [item('a', 'Pay', { due })], [task('a', 'Pay', { day: '2027-01-06' })]).items[0].due), '2027-01-06');
});
