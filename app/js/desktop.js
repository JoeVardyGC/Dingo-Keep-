// Keeps the list called Desktop the same as the To Do on this computer's desktop. Off until this
// person turns it on, on this device. The list goes only to a small program on this same computer.
import { locked, note, S, takeItems, uid, watch, addList } from './store.js';
import { meet, sameTasks, tasksOf } from './desklink.js';
import { isVaulted } from './vault.js';

const AT = 'http://127.0.0.1:47615/tasks', KEY = 'dingo.desktop', LIST = 'desktop-list';
/** The To Do this meets lives on a Linux desktop; other devices aren't offered it. */
export const canLink = /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const keep = v => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch { /* it asks again next time */ } };
export const linked = () => canLink && !!read();
let state = 'off', nudge = null, running = false, say = () => {};
const hooks = [];
export const onLink = fn => hooks.push(fn);
const become = s => { if (s !== state) { state = s; hooks.forEach(f => f()); } };
export const linkState = () => ({ off: 'Your To Do on the desktop and a list called Desktop stay the same', wait: 'Waiting for the desktop on this computer', on: 'Linked. Your Desktop list and your desktop’s colours are here' }[state]);

const rest = ms => new Promise(r => { const t = setTimeout(done, ms); function done() { clearTimeout(t); r(); } wake = done; });
let wake = () => {};
/** The desktop's tasks; held open there until something changes, or until [nudge]. */
async function ask(after) {
  nudge = new AbortController();
  const stop = setTimeout(() => nudge?.abort(), 40_000);
  try {
    const r = await fetch(`${AT}?after=${after}`, { signal: nudge.signal, cache: 'no-store', credentials: 'omit' });
    if (!r.ok) throw new Error('desktop ' + r.status);
    return await r.json();
  } finally { clearTimeout(stop); }
}
const send = (version, tasks) => fetch(AT, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version, tasks }), cache: 'no-store', credentials: 'omit' });

/** One meeting; returns the desktop's version once both sides hold the same, or '' to ask again. */
async function settle({ version, tasks }) {
  const kept = read();
  if (!kept) return '';
  const was = kept.account === S.account ? kept.was : [], n = note(LIST);
  if (!n) {
    // only once Drive has answered is it sure there's no such list on another device
    if (S.status !== 'saved') { await rest(2000); return ''; }
    if (kept.account === S.account && kept.made) { setLink(false); say('Your Desktop list is gone, so its link is off.'); return ''; }
    addList(LIST, 'Desktop', [{ id: uid(), text: '', done: false }]);
    keep({ account: S.account, made: true, was: [] });
    return '';
  }
  if (isVaulted(n) || locked(n)) { await rest(5000); return ''; }
  const seen = n.items || [], { items, desk } = meet(was, seen, tasks);
  if (!sameTasks(desk, tasks)) {
    const r = await send(version, desk);
    if (r.status === 409) return '';
    if (!r.ok) throw new Error('desktop ' + r.status);
    ({ version } = await r.json());
  }
  if (!read()) return '';
  // whatever was typed while the desktop answered is kept
  const now = note(LIST);
  if (!now) return '';
  const late = now.items !== n.items, final = late ? meet(tasksOf(seen), now.items || [], tasksOf(items)).items : items;
  keep({ account: S.account, made: true, was: desk });
  if (final !== now.items) takeItems(LIST, final);
  return late ? '' : version;
}
async function run() {
  if (running || !linked()) return;
  running = true;
  // one window does the work when Dingo is open in two
  await navigator.locks.request('dingo-desktop', async () => {
    let version = '', slow = 3000;
    while (linked()) {
      if (!S.account || S.status === 'loading') { become('wait'); await rest(1000); continue; }
      try {
        const got = await ask(dirty ? '' : version);
        dirty = false;
        become('on'); slow = 3000;
        version = await settle(got);
      } catch (e) {
        if (e.name === 'AbortError') { version = ''; continue; }
        version = ''; become('wait'); await rest(slow); slow = Math.min(slow * 2, 60_000);
      }
    }
  });
  running = false; become('off');
  if (linked()) run();
}
let dirty = false, soon = 0, last = null;
watch(() => {
  if (!linked()) return;
  run();
  const items = note(LIST)?.items;
  if (items === last) return;
  last = items; clearTimeout(soon);
  soon = setTimeout(() => { dirty = true; nudge?.abort(); }, 500);
});
export function setLink(on) { keep(on ? { account: S.account, made: false, was: [] } : null); last = null; if (on) { become('wait'); run(); } else { nudge?.abort(); wake(); become('off'); } }
export const linkSpeaks = fn => { say = fn; };
