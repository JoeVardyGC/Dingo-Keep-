// How a list in Dingo and the To Do on this computer's desktop meet. Nothing here touches the page,
// so it can be tested. `was` is what both held when they last agreed: whichever side differs from
// it is the side that changed. Dingo's own words win when both did.
const two = n => String(n).padStart(2, '0');
/** A deadline's day here, or ''. */
export const dayOf = t => { if (!(t > 0)) return ''; const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const evening = day => new Date(day + 'T18:00').getTime();
const blank = i => !i.text?.trim();
const plain = i => ({ id: i.id, text: i.text, done: !!i.done, day: dayOf(i.due), completedAt: i.done ? i.completedAt || 0 : 0 });
/** What a list's lines are to the desktop; ones still empty aren't tasks yet. */
export const tasksOf = items => items.filter(i => !blank(i)).map(plain);
const differs = (a, b) => a.text !== b.text || !!a.done !== !!b.done || (a.day || '') !== (b.day || '');
export const sameTasks = (a, b) => a.length === b.length && a.every((x, i) => x.id === b[i].id && !differs(x, b[i]));

/** [task]'s words, tick and day put on Dingo's own [item]; the item itself when nothing is new. */
function wear(item, task) {
  const now = plain(item);
  if (!differs(now, task)) return item;
  const { due, completedAt, ...rest } = item, day = task.day || '';
  const at = day === now.day ? due : day ? evening(day) : 0;
  return { ...rest, text: task.text, done: !!task.done, ...(at > 0 ? { due: at } : {}), ...(task.done ? { completedAt: (now.done && completedAt) || task.completedAt || Date.now() } : {}) };
}

/** Joins the list's [items] with the desktop's [tasks]; gives each side what it should hold now. */
export function meet(was, items, tasks) {
  // a desktop that lost everything at once was reset, not tidied: it gets its tasks back
  if (!tasks.length && was.length > 1) was = [];
  const before = new Map(was.map(x => [x.id, x])), there = new Map(tasks.map(x => [x.id, x]));
  const mine = [], desk = [];
  for (const item of items) {
    const b = before.get(item.id), t = there.get(item.id);
    there.delete(item.id);
    // someone is still typing it: neither side is told yet
    if (blank(item)) { mine.push(item); if (t) desk.push(t); continue; }
    const m = plain(item);
    if (!t) { if (b && !differs(m, b)) continue; mine.push(item); desk.push(m); continue; }
    const pick = key => ((m[key] || '') !== (b?.[key] || '') || !b ? m[key] : t[key]);
    const next = { id: m.id, text: pick('text'), done: !!pick('done'), day: pick('day') || '', completedAt: m.completedAt || t.completedAt || 0 };
    if (!next.text.trim()) next.text = m.text;
    mine.push(wear(item, next)); desk.push(next);
  }
  // what's left is only on the desktop: new there, or taken off the list here
  const fresh = [];
  for (const t of there.values()) {
    const b = before.get(t.id);
    if ((b && !differs(t, b)) || blank(t)) continue;
    fresh.push(wear({ id: t.id, text: '', done: false }, t)); desk.push(t);
  }
  const end = mine.length && blank(mine.at(-1)) ? mine.length - 1 : mine.length;
  if (fresh.length) mine.splice(end, 0, ...fresh);
  const same = mine.length === items.length && mine.every((x, i) => x === items[i]);
  return { items: same ? items : mine, desk };
}
