// Labels, the archive and reminders. Each is a word or a time on the note itself, so they travel with it:
// note.labels (names), note.filed (when it was archived; `archived` is a list's ticked items), note.remind (when).
import { note, patch, S } from './store.js';
import { candy, dialog, faceOf, h, icon, pill, saveBlob, sheet, toast } from './ui.js';
import { back, go, nav, swap } from './nav.js';
import { lockOn } from './lock.js';
import { dayKey, habitsDue } from './remind.js';

// ---- labels ------------------------------------------------------------------------------------
const alike = (a, b) => a.toLowerCase() === b.toLowerCase();
/** Every label in use, in order. One no note wears is no more. */
export const allLabels = () => [...new Set(S.lib.notes.flatMap(n => n.labels || []))].sort((a, b) => a.localeCompare(b));
export const wears = (n, label) => !!n.labels?.includes(label);
export function labelNote(id) {
  const list = h('div', {}), box = h('input', { placeholder: 'New label, such as School', ariaLabel: 'New label', maxLength: 30, enterKeyHint: 'done' });
  const put = (name, on) => { const now = note(id)?.labels || []; patch(id, { labels: on ? [...now, name] : now.filter(x => x !== name) }); dispatchEvent(new CustomEvent('notemeta', { detail: id })); draw(); };
  const draw = () => list.replaceChildren(...allLabels().map(name => { const on = wears(note(id), name); return h('button', { className: 'row', role: 'checkbox', ariaChecked: String(on), onclick: () => { put(name, !on); [...list.children].find(b => b.textContent === name)?.focus(); } }, h('i', { style: `--c:${candy.Sky}` }, icon('tag', 19)), h('span', {}, name), on && icon('check', 20)); }));
  const make = e => { e.preventDefault(); const v = box.value.trim().replace(/\s+/g, ' '); if (!v) return box.focus(); const known = allLabels().find(x => alike(x, v)) || v; if (!wears(note(id), known)) put(known, true); box.value = ''; };
  draw();
  sheet('Labels', `For “${faceOf(note(id))}”`, [h('form', { className: 'newlabel', onsubmit: make }, h('div', { className: 'field' }, box), pill('Add', null, { tint: candy.Sky, type: 'submit' })), list]);
}
/** Renames a label on every note that wears it, or with nothing given, takes it off them. */
export function changeLabel(name, to) {
  const into = to && (allLabels().find(x => x !== name && alike(x, to)) || to);
  for (const n of S.lib.notes.filter(x => wears(x, name))) patch(n.id, { labels: [...new Set(n.labels.flatMap(x => (x !== name ? [x] : into ? [into] : [])))] });
  if (nav.shelf === 'label:' + name) swap({ shelf: into ? 'label:' + into : 'All' });
}

// ---- archive -----------------------------------------------------------------------------------
export function fileAway(id) {
  const n = note(id), was = n.pinned;
  if (n.filed) { patch(id, { filed: 0 }); return toast('Back on your desk'); }
  if (nav.note === id) back();
  patch(id, { filed: Date.now(), pinned: false });
  toast(`“${faceOf(n)}” archived`, 'Undo', () => { if (note(id)) patch(id, { filed: 0, pinned: was }); });
}

// ---- reminders ---------------------------------------------------------------------------------
const two = n => String(n).padStart(2, '0');
const forBox = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`; };
const at = (days, hour) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.getTime(); };
export const whenDue = t => {
  const d = new Date(t), days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5), time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return days === 0 ? `Today, ${time}` : days === 1 ? `Tomorrow, ${time}` : days === -1 ? `Yesterday, ${time}` : `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
};
const stamp = t => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
/** Google Calendar with the event filled in: the person saves it there themselves, so Dingo needs no say over their calendar. */
export const calendarLink = (title, t) => 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${stamp(t)}/${stamp(t + 1_800_000)}` });
const line = s => s.replace(/([\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
export const calendarFile = (title, t, id) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dingo//EN', 'BEGIN:VEVENT', `UID:${id}-${t}@dingo`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(t)}`, `DTEND:${stamp(t + 1_800_000)}`, `SUMMARY:${line(title)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${line(title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
export function remindMe(id) {
  const n = note(id), name = faceOf(n), evening = at(0, 18);
  const box = h('input', { type: 'datetime-local', ariaLabel: 'When', value: forBox(n.remind || at(1, 9)), min: forBox(Date.now()) });
  const chosen = () => { const t = new Date(box.value).getTime(); if (!(t > Date.now())) { toast('Choose a time that’s still to come.'); box.focus(); return 0; } return t; };
  const keep = () => { const t = chosen(); if (!t) return 0; patch(id, { remind: t }); dispatchEvent(new CustomEvent('notemeta', { detail: id })); if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); return t; };
  const quick = (label, t) => h('button', { className: 'chip', type: 'button', onclick: () => { box.value = forBox(t); } }, label);
  const d = sheet('Remind me', `About “${name}”`, [
    h('div', { className: 'quick' }, evening > Date.now() + 600_000 && quick('This evening', evening), quick('Tomorrow morning', at(1, 9)), quick('Next week', at(7, 9))),
    h('div', { className: 'field' }, box),
    h('div', { className: 'pair' }, pill('Save', () => { const t = keep(); if (t) { d.close(); toast(`Dingo will remind you ${whenDue(t).replace(/^T/, 't')}`); } }, { tint: candy.Sky }), n.remind && pill('Remove', () => { patch(id, { remind: 0 }); dispatchEvent(new CustomEvent('notemeta', { detail: id })); d.close(); toast('Reminder removed'); })),
    h('p', { className: 'aside' }, 'Dingo reminds you while it’s open. To be reminded when it’s closed too, also put it in your calendar:'),
    h('button', { className: 'row', onclick: () => { const t = keep(); if (t) open(calendarLink(name, t), '_blank', 'noopener'); } }, h('i', { style: `--c:${candy.Sky}` }, icon('calendar-plus', 19)), h('span', {}, 'Google Calendar', h('small', {}, 'Opens with it filled in. Tap Save there')), icon('external-link', 18)),
    h('button', { className: 'row', onclick: () => { const t = keep(); if (t) saveBlob(new Blob([calendarFile(name, t, id)], { type: 'text/calendar' }), 'Dingo reminder.ics'); } }, h('i', { style: `--c:${candy.Tangerine}` }, icon('file-down', 19)), h('span', {}, 'Another calendar', h('small', {}, 'Saves a small file your calendar app opens')))]);
}
export const reminders = () => S.lib.notes.filter(n => n.remind > 0).sort((a, b) => a.remind - b.remind);
function ring() {
  // not over the lock: it would show what the note is called
  if (!S.account || S.status === 'loading' || document.querySelector('dialog.locked, dialog.intro')) return;
  const due = reminders().filter(n => n.remind <= Date.now());
  if (!due.length) return;
  const [first] = due, name = faceOf(first), when = whenDue(first.remind), many = due.length > 1;
  for (const n of due) patch(n.id, { remind: 0, reminded: n.remind });
  if (document.visibilityState === 'hidden' && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.getRegistration().then(r => r?.showNotification(lockOn() ? 'Dingo reminder' : many ? `${due.length} reminders` : name, { body: lockOn() ? 'Open Dingo to see it.' : many ? due.map(faceOf).join(', ') : 'Reminder from Dingo', tag: first.id, icon: 'assets/img/app-192.png', data: { id: first.id } })).catch(() => {});
  dialog({ title: many ? `${due.length} reminders` : name, name: 'bell', tint: candy.Tangerine, body: many ? h('div', {}, due.map(n => h('button', { type: 'button', className: 'row', onclick: e => { e.currentTarget.closest('dialog').close(); go({ note: n.id }); } }, h('span', {}, faceOf(n), h('small', {}, whenDue(first.remind)))))) : `Reminder for ${when.replace(/^[TY]/, c => c.toLowerCase())}.`, yes: many ? 'OK' : 'Open', no: many ? null : 'Done', go: () => { if (!many && note(first.id)) go({ note: first.id }); } });
}
// ---- habit reminders ---------------------------------------------------------------------------
// A habit's time of day rings once a day on each device, up to two hours late (a phone may have paused
// Dingo), and not once it's done. What has rung is kept on this device only, so syncing stays quiet.
const RUNG = 'dingo.rung';
const rungDays = () => { try { const o = JSON.parse(localStorage.getItem(RUNG) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } };
function ringHabits() {
  if (!S.account || S.status === 'loading' || document.querySelector('dialog.locked, dialog.intro')) return;
  const due = habitsDue(S.lib.habits, new Date(), rungDays());
  if (!due.length) return;
  const key = dayKey(), rung = rungDays(), live = new Set((S.lib.habits || []).map(x => x.id)), kept = {};
  for (const [id, day] of Object.entries(rung)) if (live.has(id) && day === key) kept[id] = day;
  for (const hb of due) kept[hb.id] = key;
  try { localStorage.setItem(RUNG, JSON.stringify(kept)); } catch { /* it may ring again */ }
  const many = due.length > 1, name = many ? `${due.length} habits` : due[0].title || 'Your habit', list = due.map(x => x.title || 'Habit').join(', ');
  if (document.visibilityState === 'hidden' && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.getRegistration().then(r => r?.showNotification(lockOn() ? 'Dingo reminder' : name, { body: lockOn() ? 'Open Dingo to see it.' : many ? list : 'Time for your habit', tag: 'habits-' + key, icon: 'assets/img/app-192.png', data: { page: 'habits' } })).catch(() => {});
  dialog({ title: name, name: 'bell', tint: candy.Tangerine, body: many ? `Time for ${list}.` : 'It’s time for this habit.', yes: 'Open', no: 'Done', go: () => go({ page: 'habits' }) });
}
const ringAll = () => { ring(); ringHabits(); };
setInterval(ringAll, 15_000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(ringAll, 400); });
export const ringSoon = () => setTimeout(ringAll, 1500);
/** Asks once for leave to notify, when a habit is given a time: it can only be asked at a tap. */
export const askToNotify = () => { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); };
/** Opens the note a tapped notification was about. */
export function openAsked() { const q = new URLSearchParams(location.search), id = q.get('note'), page = q.get('page'); if (!id && !page) return; history.replaceState(history.state, '', location.pathname); if (page === 'habits') go({ page }); else if (note(id)) go({ note: id }); }
navigator.serviceWorker?.addEventListener('message', e => { if (!S.account) return; if (e.data?.page === 'habits') go({ page: 'habits' }); else if (e.data?.open && note(e.data.open)) go({ note: e.data.open }); });

/** These three, for any note's menu. */
export const extras = id => { const n = note(id); return [['Labels', 'tag', () => labelNote(id)], [n.remind > 0 ? 'Change reminder' : 'Remind me', 'bell', () => remindMe(id)], [n.filed ? 'Take out of archive' : 'Archive', 'archive', () => fileAway(id)]]; };
/** Their signs at the foot of a card. */
export const marks = n => (n.labels?.length || n.remind > 0 || n.filed) && h('footer', { className: 'notemarks' }, n.filed && h('span', {}, icon('archive', 13), 'Archived'), n.remind > 0 && h('span', {}, icon('bell', 13), whenDue(n.remind)), (n.labels || []).map(l => h('span', {}, icon('tag', 13), l)));
