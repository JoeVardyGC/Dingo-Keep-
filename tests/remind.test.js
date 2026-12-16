import test from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, habitCalendarFile, habitCalendarLink, habitEvent, habitsDue, isDoneOn, isSkippedOn, valueOn } from '../app/js/remind.js';

const at = (h, m, day = 16) => new Date(2026, 11, day, h, m); // Wednesday 16 Dec 2026
const reading = { id: 'r', title: 'Reading', remindTime: '21:00', repeat: 'custom', days: [1, 2, 4, 5, 6], logs: {} };
const course = { id: 'c', title: 'Extra course', remindTime: '21:00', repeat: 'custom', days: [0, 3], logs: {} };

test('a habit rings from its time until two hours later, on its days only', () => {
  assert.deepEqual(habitsDue([reading, course], at(20, 59)).map(x => x.id), []);
  assert.deepEqual(habitsDue([reading, course], at(21, 0)).map(x => x.id), ['c']);
  assert.deepEqual(habitsDue([reading, course], at(22, 59)).map(x => x.id), ['c']);
  assert.deepEqual(habitsDue([reading, course], at(23, 1)).map(x => x.id), []);
  assert.deepEqual(habitsDue([reading, course], at(21, 5, 17)).map(x => x.id), ['r']);
});

test('a habit already done, already rung, or with no time does not ring', () => {
  const key = dayKey(at(21, 0));
  assert.equal(habitsDue([{ ...course, logs: { [key]: 1 } }], at(21, 5)).length, 0);
  assert.equal(habitsDue([course], at(21, 5), { c: key }).length, 0);
  assert.equal(habitsDue([course], at(21, 5), { c: '2026-12-15' }).length, 1);
  assert.equal(habitsDue([{ ...course, remindTime: '' }], at(21, 5)).length, 0);
  const counted = { ...course, mode: 'count', target: 25, logs: { [key]: 10 } };
  assert.equal(habitsDue([counted], at(21, 5)).length, 1);
});

test('a habit becomes a repeating calendar event on its own days', () => {
  assert.deepEqual(habitEvent(reading, at(10, 0)), { start: '20261217T210000', end: '20261217T213000', rule: 'RRULE:FREQ=WEEKLY;BYDAY=MO,TU,TH,FR,SA' });
  assert.equal(habitEvent({ ...reading, repeat: 'daily' }, at(10, 0)).rule, 'RRULE:FREQ=DAILY');
  assert.equal(habitEvent({ ...reading, repeat: 'daily' }, at(10, 0)).start, '20261216T210000');
  const link = new URL(habitCalendarLink(course, at(10, 0)));
  assert.equal(link.searchParams.get('recur'), 'RRULE:FREQ=WEEKLY;BYDAY=SU,WE');
  const ics = habitCalendarFile({ ...course, title: 'Course; FES, AU' }, at(10, 0));
  assert.match(ics, /DTSTART:20261216T210000\r\n/);
  assert.ok(ics.includes('SUMMARY:Course\\; FES\\, AU\r\n'));
  assert.match(ics, /BEGIN:VALARM/);
});

test('a skipped day reads as skipped, not done, and never rings', () => {
  const now = new Date(2026, 11, 16, 9, 5), key = dayKey(now);
  const hb = { id: 'r', title: 'Read', mode: 'tick', repeat: 'daily', remindTime: '09:00', logs: { [key]: -1 } };
  assert.equal(isSkippedOn(hb, key), true);
  assert.equal(valueOn(hb, key), 0);
  assert.equal(isDoneOn(hb, key), false);
  assert.deepEqual(habitsDue([hb], now), []);
  const open = { ...hb, id: 's', logs: {} };
  assert.equal(isSkippedOn(open, key), false);
  assert.equal(habitsDue([open], now).length, 1);
});
