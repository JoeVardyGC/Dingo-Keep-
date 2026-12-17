// When habits are due and how they look as calendar events. Nothing here touches the page, so it can be tested.
const two = n => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export function scheduledOn(hb, date) {
  const dow = date.getDay();
  if (hb.repeat === 'weekdays') return dow >= 1 && dow <= 5;
  if (hb.repeat === 'weekends') return dow === 0 || dow === 6;
  if (hb.repeat === 'custom' && Array.isArray(hb.days) && hb.days.length) return hb.days.includes(dow);
  return true;
}
export const valueOn = (hb, key) => Math.max(0, Number(hb.logs?.[key] || 0));
export const SKIP = -1;
export const isSkippedOn = (hb, key) => Number(hb.logs?.[key]) === SKIP;
export const targetOf = hb => (hb.mode === 'count' ? Math.max(1, Number(hb.target) || 1) : 1);
export const isDoneOn = (hb, key) => valueOn(hb, key) >= targetOf(hb);

/** How late a habit's time of day may still ring, in minutes: a phone may have paused Dingo. */
export const LATE = 120;
/** The habits whose time of day has come today and that aren't done or rung yet. [rung]: habit id → day it rang. */
export function habitsDue(habits, now = new Date(), rung = {}) {
  const key = dayKey(now), mins = now.getHours() * 60 + now.getMinutes();
  return (habits || []).filter(hb => {
    const m = /^(\d{1,2}):(\d{2})/.exec(hb.remindTime || '');
    if (!m || rung[hb.id] === key || !scheduledOn(hb, now) || isDoneOn(hb, key) || isSkippedOn(hb, key)) return false;
    const late = mins - (Number(m[1]) * 60 + Number(m[2]));
    return late >= 0 && late <= LATE;
  });
}

const WEEK = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const local = t => { const x = new Date(t); return `${x.getFullYear()}${two(x.getMonth() + 1)}${two(x.getDate())}T${two(x.getHours())}${two(x.getMinutes())}00`; };
/** A habit as a repeating event at its time of day, in the calendar's own time zone, from its next day. */
export function habitEvent(hb, now = new Date()) {
  const [hh, mm] = (hb.remindTime || '00:00').split(':').map(Number), d = new Date(now);
  const days = hb.repeat === 'weekdays' ? [1, 2, 3, 4, 5] : hb.repeat === 'weekends' ? [0, 6] : hb.repeat === 'custom' && hb.days?.length ? [...hb.days].sort() : [0, 1, 2, 3, 4, 5, 6];
  d.setHours(hh, mm, 0, 0);
  for (let i = 0; i < 7 && !days.includes(d.getDay()); i++) d.setDate(d.getDate() + 1);
  const rule = days.length === 7 ? 'RRULE:FREQ=DAILY' : `RRULE:FREQ=WEEKLY;BYDAY=${days.map(i => WEEK[i]).join(',')}`;
  return { start: local(d), end: local(d.getTime() + 1_800_000), rule };
}
const stamp = t => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
const line = s => s.replace(/([\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
export const habitCalendarLink = (hb, now) => { const e = habitEvent(hb, now); return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: hb.title, dates: `${e.start}/${e.end}`, recur: e.rule }); };
export const habitCalendarFile = (hb, now) => { const e = habitEvent(hb, now); return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dingo//EN', 'BEGIN:VEVENT', `UID:${hb.id || crypto.randomUUID()}-habit@dingo`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${e.start}`, `DTEND:${e.end}`, e.rule, `SUMMARY:${line(hb.title)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${line(hb.title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n'); };

/** The seven days ending on `end`: what each habit was due, done and skipped, best first. Days before a habit was made, and what's still to do today, don't count. */
export function weekReport(habits, end = new Date(), now = new Date()) {
  const open = dayKey(now); // today is still going: what isn't done yet doesn't count as missed
  const days = Array.from({ length: 7 }, (_, i) => new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6 + i));
  const born = hb => (hb.created ? dayKey(new Date(hb.created)) : '');
  const rows = habits.map(hb => {
    let done = 0, total = 0, skipped = 0;
    for (const d of days) {
      const key = dayKey(d);
      if (!scheduledOn(hb, d) || (key < born(hb) && !hb.logs?.[key])) continue;
      if (isSkippedOn(hb, key)) { skipped++; continue; }
      if (key === open && !isDoneOn(hb, key)) continue;
      total++; if (isDoneOn(hb, key)) done++;
    }
    return { id: hb.id, title: hb.title, done, total, skipped, pct: total ? done / total : -1 };
  }).filter(r => r.total || r.skipped);
  const perDay = days.map(d => {
    const key = dayKey(d);
    let done = 0, total = 0;
    for (const hb of habits) {
      if (!scheduledOn(hb, d) || isSkippedOn(hb, key) || (key < born(hb) && !hb.logs?.[key])) continue;
      total++; if (isDoneOn(hb, key)) done++;
    }
    return { date: d, key, done, total, pct: total ? done / total : -1, open: key === open };
  });
  const done = rows.reduce((n, r) => n + r.done, 0), total = rows.reduce((n, r) => n + r.total, 0);
  const counted = perDay.filter(d => d.total && !d.open);
  const best = counted.length ? counted.reduce((a, b) => (b.pct > a.pct ? b : a)) : null;
  const worst = counted.length ? counted.reduce((a, b) => (b.pct < a.pct ? b : a)) : null;
  rows.sort((a, b) => b.pct - a.pct || b.done - a.done);
  return {
    start: days[0], end: days[6], days: perDay, done, total, pct: total ? done / total : -1, habits: rows,
    kept: rows.filter(r => r.total && r.done === r.total),
    slipped: rows.filter(r => r.total && r.pct < 0.5),
    best: best && best.pct > (worst?.pct ?? -1) ? best : null,
    worst: worst && best && worst.pct < best.pct ? worst : null,
  };
}
