// The notes on this device, every change made to them, and their round trips to Drive.
import { CLIENT_ID, SCOPE } from './config.js';
import { Drive, MemoryDrive } from './drive.js';
import { emptyLibrary, encode, KEPT_DAYS, LIBRARY, MEDIA, mediaNames, merge, syncOnce } from './sync.js';
import { dropMedia, freshMedia, installed, keepCopy, keepPass, mediaHeld, putMedia, readCopy, readMedia, readPass, tidyText, wipe } from './device.js';
import { readMap } from './mind.js';
import { helloSound, oldChime, spoken, starter, starterHabits } from './starter.js';
import { isVaulted, lockVault } from './vault.js';

export { installed, KEPT_DAYS };
export const S = { lib: emptyLibrary(), drive: null, account: null, demo: false, status: 'saved', dirty: false, sending: false };
export const STATUS = { loading: 'Opening your notes…', saving: 'Saving…', saved: 'Saved to Google Drive', failed: 'Can’t reach Google Drive. Try again', signin: installed ? 'Tap to sync' : 'Sign in to keep saving', offline: 'Offline. Saved on this device', newer: 'Reload to update the app' };
const media = new Map(), urls = new Map(), hooks = [];
let running = null, timer = 0, tokens = null;

/** Called with 'local' (changed here), 'remote' (changed by a sync), 'status', 'open' (signed in). */
export const watch = fn => hooks.push(fn);
const tell = what => hooks.forEach(f => f(what));

export const note = id => S.lib.notes.find(n => n.id === id);
export const folderOf = id => S.lib.folders.find(f => f.id === id);
export const fileOf = id => S.lib.files.find(f => f.id === id);
export const habit = id => (S.lib.habits || []).find(x => x.id === id);
export const locked = n => S.lib.locked.includes(n.id);
export const uid = () => crypto.randomUUID();
/** Now, but always later than [t], so a change wins even when this computer's clock is behind. */
const after = t => Math.max(Date.now(), (t || 0) + 1);

// ---- changes -----------------------------------------------------------------------------------
function touched() { S.dirty = true; hold(); if (S.drive) setStatus('saving'); clearTimeout(timer); timer = setTimeout(sync, 1200); tell('local'); }
const set = fields => { S.lib = { ...S.lib, ...fields }; };
export function patch(id, fields) {
  set({ notes: S.lib.notes.map(n => (n.id === id ? { ...n, ...fields, updated: after(n.updated) } : n)) });
  touched();
}
export function add(kind, fields = {}) {
  const now = Date.now();
  const n = {
    id: uid(), kind, title: '', body: '', images: [], duration: 0, wave: [], created: now, updated: now, pinned: false, folder: '', moved: 0,
    items: kind === 'List' ? [{ id: uid(), text: '', done: false }] : [], ...(kind === 'Map' ? { map: JSON.stringify(readMap('')) } : {}), ...fields,
  };
  set({ notes: [n, ...S.lib.notes] });
  touched();
  if (kind === 'Voice') tried('voice'); else if (kind === 'Map') tried('map');
  return n;
}
/** This person's theme, name and card order, kept with their notes. */
export function keepLook(look) { if (S.account && !S.demo) { set({ look: { ...look, updated: after(S.lib.look?.updated) } }); touched(); } }
export const isEmpty = n => !locked(n) && !isVaulted(n) && !n.title?.trim() && !n.body?.trim() && !(n.items || []).some(i => i.text.trim()) && !n.archived?.length && !n.images?.length && !n.audio;
const LIST = { note: ['notes', 'deletedNotes'], file: ['files', 'deletedFiles'] };
/** Takes a note or file out, into the recycle bin when [keep]; returns what puts it back. */
function discard(type, x, keep) {
  const [list, gone] = LIST[type], at = after(x.updated);
  set({ [list]: S.lib[list].filter(y => y.id !== x.id), [gone]: { ...S.lib[gone], [x.id]: at }, ...(keep ? { bin: [{ id: x.id, type, at, item: x }, ...S.lib.bin.filter(b => b.id !== x.id)] } : {}) });
  touched();
  return () => putBack(type, x);
}
function putBack(type, x) {
  const [list, gone] = LIST[type];
  set({ [list]: [{ ...x, folder: x.folder && folderOf(x.folder) ? x.folder : '', updated: after(S.lib[gone][x.id]) }, ...S.lib[list].filter(y => y.id !== x.id)], bin: S.lib.bin.filter(b => b.id !== x.id) });
  touched();
}
export function restore(id) { const b = S.lib.bin.find(x => x.id === id); if (b) putBack(b.type, b.item); }
/** Deletes these from the recycle bin for good. */
export function clearBin(ids) {
  const out = new Set(ids), cleared = { ...S.lib.cleared };
  for (const b of S.lib.bin) if (out.has(b.id)) cleared[b.id] = after(b.at);
  set({ bin: S.lib.bin.filter(b => !out.has(b.id)), cleared }); touched();
}
/** Deletes a note; returns what puts it back. One with nothing in it isn't worth a place in the bin. */
export function removeNote(id, keep = true) { const n = note(id); return n ? discard('note', n, keep && (n.kind === 'Map' || !isEmpty(n))) : () => {}; }
export function move(id, to) { set({ notes: S.lib.notes.map(n => (n.id === id ? { ...n, folder: to, moved: after(n.moved) } : n)) }); touched(); }
/** Keeps a file in this person's Drive; [fields] may give its folder or pages. */
export function addFile(blob, name, fields = {}) {
  const now = Date.now(), ext = (name.match(/\.([a-z0-9]{1,8})$/i)?.[1] || 'bin').toLowerCase();
  const f = { id: uid(), name, media: keepMedia(blob, ext), size: blob.size, starred: false, folder: '', created: now, updated: now, opened: now, ...fields };
  set({ files: [f, ...S.lib.files] }); touched();
  return f;
}
export function changeFile(id, fields) { set({ files: S.lib.files.map(f => (f.id === id ? { ...f, ...fields, updated: after(f.updated) } : f)) }); touched(); }
/** Opening a file only moves it up in Recent. */
export function openedFile(id) { set({ files: S.lib.files.map(f => (f.id === id ? { ...f, opened: Date.now() } : f)) }); touched(); }
export function removeFile(id) { const f = fileOf(id); return f ? discard('file', f, true) : () => {}; }
export const blobOf = async name => (await fetch(await url(name))).blob();
export function addFolder(name, icon = '📁') {
  const now = Date.now(), f = { id: uid(), name, icon, created: now, updated: now, files: [] };
  set({ folders: [f, ...S.lib.folders] }); touched();
  return f;
}
export function changeFolder(id, fields) {
  set({ folders: S.lib.folders.map(f => (f.id === id ? { ...f, ...fields, updated: after(f.updated || f.created) } : f)) });
  touched();
}
export function removeFolder(id) {
  const f = folderOf(id);
  if (!f) return;
  set({
    folders: S.lib.folders.filter(x => x.id !== id), deletedFolders: { ...S.lib.deletedFolders, [id]: after(f.updated || f.created) },
    notes: S.lib.notes.map(n => (n.folder === id ? { ...n, folder: '', moved: after(n.moved) } : n)),
    files: S.lib.files.map(f => (f.folder === id ? { ...f, folder: '', updated: after(f.updated) } : f)),
  });
  touched();
}
/** Ticks a step of the first list once it's been tried. */
export function tried(step) { if (note('start-list')?.items.some(i => i.id === step && !i.done)) tick('start-list', step); }
export function tick(id, item) {
  patch(id, { items: note(id).items.map(i => (i.id === item ? { ...i, done: !i.done, completedAt: i.done ? undefined : Date.now() } : i)) });
}
export function addHabit(fields = {}) {
  const now = Date.now();
  const h = { id: uid(), title: '', kind: 'build', mode: 'tick', target: 1, unit: '', repeat: 'daily', days: [0, 1, 2, 3, 4, 5, 6], chain: '', remindTime: '', logs: {}, logAt: {}, created: now, updated: now, ...fields };
  set({ habits: [...(S.lib.habits || []), h] });
  touched();
  return h;
}
export function patchHabit(id, fields) {
  set({ habits: (S.lib.habits || []).map(x => (x.id === id ? { ...x, ...fields, updated: after(x.updated || x.created) } : x)) });
  touched();
}
export function removeHabit(id) {
  const cur = habit(id);
  if (!cur) return;
  set({ habits: (S.lib.habits || []).filter(x => x.id !== id), deletedHabits: { ...(S.lib.deletedHabits || {}), [id]: after(cur.updated || cur.created) } });
  touched();
}
export function logHabit(id, dayKey, value) {
  const cur = habit(id);
  if (!cur) return;
  const t = after(Math.max(cur.updated || 0, cur.logAt?.[dayKey] || 0));
  const logs = { ...(cur.logs || {}) }, logAt = { ...(cur.logAt || {}), [dayKey]: t };
  if (value > 0 || value === -1) logs[dayKey] = value; else delete logs[dayKey];
  set({ habits: (S.lib.habits || []).map(x => (x.id === id ? { ...x, logs, logAt, updated: t } : x)) });
  touched();
}

// ---- the copy on this device, for the installed app ----------------------------------------------------
let kept = true, saver = 0, closing = false;
const fresh = new Set(), tooBig = new Set();
function hold() { if (!installed || closing || !S.account || S.demo) return; kept = false; clearTimeout(saver); saver = setTimeout(persist, 250); }
async function persist() {
  clearTimeout(saver);
  if (!installed || closing || kept || !S.account || S.demo) return;
  const { lib } = S;
  try { await keepCopy(S.account, lib, unsaved()); if (S.lib === lib) kept = true; } catch (e) { console.warn('Copy:', e?.message); }
}
/** Opens the notes kept on this device; false when there are none of this person's. */
export async function openCopy() {
  if (!installed) return false;
  try {
    const c = await readCopy();
    if (!c) return false;
    if (c.account !== remembered()) { await wipe(); return false; }
    const lib = merge(c.lib, emptyLibrary()), wanted = mediaNames(lib), stray = [];
    for (const [name, blob] of await freshMedia()) if (wanted.has(name)) { media.set(name, blob); fresh.add(name); } else stray.push(name);
    if (stray.length) dropMedia(stray).catch(() => {});
    if (S.account) return false;
    Object.assign(S, { lib, account: c.account, dirty: !!c.dirty, status: waiting() });
  } catch (e) { console.warn('Copy:', e?.message); return false; }
  navigator.storage?.persist?.().catch(() => {});
  tell('open'); tell('remote');
  resume();
  return true;
}
/** Goes back to syncing without a word while Google's last pass still holds. */
async function resume() {
  const p = navigator.onLine && await readPass().catch(() => null);
  if (!p || S.drive || closing || p.account !== S.account || p.until < Date.now()) return;
  S.drive = new Drive(p.token); setStatus('saving'); sync();
}
const waiting = () => (navigator.onLine ? 'signin' : 'offline');
/** Brings down what isn't here yet, newest first, so it opens without internet; drops what nothing uses. */
let filling = false;
async function fill() {
  if (!installed || filling || closing) return;
  filling = true;
  try {
    for (const name of [...fresh]) if (!media.has(name)) { const b = await readMedia(name); if (b && !closing) await putMedia(name, b, false); fresh.delete(name); }
    const here = new Set(await mediaHeld()), all = mediaNames(S.lib), want = [...mediaNames({ ...S.lib, bin: [] })].filter(n => !here.has(n) && !media.has(n) && !tooBig.has(n));
    const spare = [...here].filter(n => !all.has(n) && !media.has(n));
    if (spare.length) await dropMedia(spare);
    await tidyText(all);
    if (!want.length || navigator.connection?.saveData) return;
    const { drive } = S, held = new Map((await drive.list()).map(f => [f.name, f]));
    let room = 300e6 - [...here].reduce((s, n) => s + Number(held.get(MEDIA + n)?.size || 0), 0);
    for (const name of want) {
      const f = held.get(MEDIA + name), size = Number(f?.size || 0);
      if (!f) continue;
      if (size > 25e6 || size > room) { tooBig.add(name); continue; }
      const blob = await drive.blob(f.id);
      if (closing || S.drive !== drive) return;
      await putMedia(name, blob, false); room -= size;
    }
  } catch (e) { console.warn('Copy:', e?.message); } finally { filling = false; }
}

// ---- Drive -------------------------------------------------------------------------------------
/** This device's record of each note as Drive last had it, so two devices' edits to one note are both kept. */
const BASE = 'dingo.base.';
const readBase = () => { try { return S.account && !S.demo ? JSON.parse(localStorage.getItem(BASE + S.account) || 'null') : null; } catch { return null; } };
const saveBase = lib => { try { if (S.account && !S.demo) localStorage.setItem(BASE + S.account, JSON.stringify(Object.fromEntries(lib.notes.map(n => [n.id, n.updated || 0])))); } catch { /* the next round keeps the later edit, as before */ } };
const state = { get: () => S.lib, set: v => { S.lib = v; }, media, base: readBase, synced: saveBase };
export async function sync() {
  if (!S.drive) { if (S.account) setStatus(waiting()); return; }
  if (running) return running;
  clearTimeout(timer);
  S.sending = S.dirty; S.dirty = false;
  if (S.sending) setStatus('saving');
  const before = JSON.stringify(S.lib), opening = S.status === 'loading', had = new Set(S.lib.notes.map(n => n.id));
  running = (async () => {
    try {
      await syncOnce(S.drive, state);
      setStatus(S.dirty ? 'saving' : 'saved');
      const kept = S.lib.notes.filter(n => n.copyOf && !had.has(n.id));
      if (kept.length) say(kept.length === 1
        ? `“${note(kept[0].copyOf)?.title || 'A note'}” was changed on two devices. Both versions are kept, the earlier one as a copy.`
        : `${kept.length} notes were changed on two devices. Both versions of each are kept, the earlier ones as copies.`);
    } catch (e) {
      S.dirty = S.dirty || S.sending;
      if (installed && e.status === 401) keepPass(null).catch(() => {});
      setStatus(e.status === 401 ? 'signin' : e.message === 'newer-version' ? 'newer' : installed && !navigator.onLine ? 'offline' : 'failed');
      console.warn('Sync:', e.message);
    }
    S.sending = false;
    hold();
    if (opening || JSON.stringify(S.lib) !== before) tell('remote');
    if (S.status === 'saved') fill();
  })();
  await running;
  running = null;
  if (S.dirty && S.status !== 'signin' && S.status !== 'newer') timer = setTimeout(sync, ['failed', 'offline'].includes(S.status) ? 15000 : 800);
}
function setStatus(s) { if (S.status !== s) { S.status = s; tell('status'); } }
export function mend() { if (S.status === 'signin' || (!S.drive && navigator.onLine)) signIn(); else if (!S.drive) say('You’re offline. Your changes are saved on this device and will sync when you’re back online.'); else if (S.status === 'newer') location.reload(); else sync(); }

const TYPES = { wav: 'audio/wav', m4a: 'audio/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg', aac: 'audio/aac', flac: 'audio/flac', mp4: 'audio/mp4', png: 'image/png', webp: 'image/webp', gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg', pdf: 'application/pdf' };
/** A file's bytes: from this device if they're here, else from Drive. */
export async function bytes(name) {
  let blob = media.get(name) || (installed && await readMedia(name).catch(() => null));
  if (!blob) {
    if (!S.drive) throw new Error('offline');
    const f = (await S.drive.list()).find(x => x.name === MEDIA + name);
    if (!f) throw new Error('missing');
    blob = await S.drive.blob(f.id);
    if (installed && !closing && blob.size < 50e6) putMedia(name, blob, false).catch(() => {});
  }
  return blob;
}
/** A picture or recording, fetched from Drive once. */
export function url(name) {
  if (!urls.has(name)) urls.set(name, (async () => {
    const blob = await bytes(name);
    return URL.createObjectURL(new Blob([blob], { type: TYPES[name.split('.').pop().toLowerCase()] || 'application/octet-stream' }));
  })().catch(e => { urls.delete(name); throw e; }));
  return urls.get(name);
}
/** Keeps a new file for the next sync; returns its name. */
export function keepMedia(blob, ext) {
  const name = `${uid()}.${ext}`;
  media.set(name, blob); if (installed) { fresh.add(name); putMedia(name, blob, true).catch(() => say('This device is out of space. Sync before you close Dingo.')); }
  urls.set(name, Promise.resolve(URL.createObjectURL(blob)));
  return name;
}

/** Why a picture, recording or file didn't open. */
export const whyNot = e => (e?.message === 'offline' ? 'This isn’t on this device yet. Connect and sync, then try again.' : e?.message === 'missing' ? 'This isn’t in Google Drive yet. Sync the device it’s on, then try again.' : 'This couldn’t be opened. Check your connection, then try again.');
let say = () => {};
export const speakThrough = fn => { say = fn; };
const ACCOUNT = 'dingo.account';
export const remembered = () => { try { return localStorage.getItem(ACCOUNT) || ''; } catch { return ''; } };
let asking = 0, gaveUp = false, quietly = false;
/** [quiet] is the app's own doing, at the person's first touch; it says nothing if it doesn't work out. */
export function signIn(quiet) {
  quietly = quiet === true;
  if (!CLIENT_ID) return say('Google sign-in isn’t set up for this web app yet.');
  if (!window.google?.accounts) return say('Google didn’t load. Check your connection, then reload the page.');
  tokens ||= google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID, scope: SCOPE,
    callback: async r => {
      asking = 0;
      if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) { gaveUp = true; if (quietly) return; return say('Allow access to the app’s Drive folder to open your notes.'); }
      const next = new Drive(r.access_token);
      try {
        const user = await next.user();
        // a different account must never receive this one's notes
        if (S.account && !S.demo && S.account !== user.emailAddress) return say(`Sign in as ${S.account} to save these notes.`);
        try { localStorage.setItem(ACCOUNT, user.emailAddress); } catch { /* they choose the account again next time */ }
        gaveUp = false;
        if (S.demo) {
          clearTimeout(timer);
          S.lib = emptyLibrary(); S.dirty = false; S.sending = false;
          media.clear(); urls.forEach(p => p.then(URL.revokeObjectURL).catch(() => {})); urls.clear();
          S.account = null; S.demo = false;
        }
        if (installed && !closing) keepPass({ account: user.emailAddress, token: r.access_token, until: Date.now() + (Number(r.expires_in) || 0) * 1000 - 60_000 }).catch(() => {});
        await start(next, user.emailAddress);
      } catch { if (!quietly) say('Couldn’t reach Google Drive. Try again.'); }
    },
    // a window the browser held back may open at the next touch; one the person closed isn't opened again by itself
    error_callback: e => { asking = 0; if (e?.type !== 'popup_failed_to_open') gaveUp = true; if (!quietly) say('Sign-in was closed before it finished.'); },
  });
  asking = Date.now();
  tokens.requestAccessToken({ prompt: S.account || remembered() ? '' : 'select_account', login_hint: S.account || remembered() || undefined });
}
// Google reconnects only when someone touches the screen, so the first touch anywhere does it. A touch
// that starts typing, unlocking or following a link is left alone.
document.addEventListener('click', e => {
  if (!e.isTrusted || S.status !== 'signin' || !S.account || S.demo || closing || gaveUp || Date.now() - asking < 60_000 || !navigator.onLine || !window.google?.accounts) return;
  if (!e.target.closest?.('#state,dialog.locked,input,textarea,select,a,[contenteditable=true]')) signIn(true);
});
export async function start(drive, who, demo = false) {
  const first = !S.account;
  Object.assign(S, { drive, account: who, demo });
  if (first) { S.status = 'loading'; tell('open'); } else setStatus('saving');
  await sync();
  if (first && S.status === 'saved' && oldChime(note('start-voice'))) {
    const sound = await helloSound();
    if (sound && oldChime(note('start-voice'))) { const fresh = spoken(keepMedia, sound); set({ notes: S.lib.notes.map(n => (n.id === 'start-voice' ? { ...n, ...fresh, updated: after(n.updated) } : n)) }); touched(); tell('remote'); }
  }
  // whoever deleted the first cards doesn't get them back
  if (!first || S.status !== 'saved' || S.lib.deletedNotes['start-list']) return;
  const held = note('start-list'), old = note('start-note'), bare = !S.lib.notes.length && !S.lib.files.length;
  if (held && !held.items.some(i => i.id === '1')) return;
  const guide = !bare || S.lib.deletedFiles['start-pdf'] ? null : await fetch('assets/welcome.pdf').then(r => (r.ok ? r.blob() : null)).catch(() => null), sound = bare ? await helloSound() : null, now = Date.now();
  // someone with notes already gets only the list; the first version's list and note give way to these, unless they've been written in
  const cards = starter(keepMedia, sound).filter(n => n.id === 'start-list' || (bare && !S.lib.deletedNotes[n.id]));
  set({ notes: [...cards.map(n => (held && n.id === 'start-list' ? { ...n, updated: after(held.updated), folder: held.folder, moved: held.moved } : n)), ...S.lib.notes.filter(n => n.id !== 'start-list' && !(n === old && n.updated <= n.created))],
    ...(old && old.updated <= old.created ? { deletedNotes: { ...S.lib.deletedNotes, 'start-note': after(old.updated) } } : {}) });
  if (guide) set({ files: [{ id: 'start-pdf', name: 'Welcome to Dingo.pdf', media: keepMedia(guide, 'pdf'), size: guide.size, starred: false, folder: '', created: now, updated: now, opened: now }, ...S.lib.files] });
  if (bare && !(S.lib.habits || []).length) {
    const seedHabits = starterHabits(false).filter(x => !(S.lib.deletedHabits || {})[x.id]);
    if (seedHabits.length) set({ habits: seedHabits });
  }
  touched(); tell('remote'); if (!held) tell('new');
}
/** A local, in-memory sandbox desk so visitors can explore Dingo before signing in. */
export async function tryDemo() {
  if (S.account) return;
  await start(new MemoryDrive(), 'Demo mode', true);
  if (!S.demo) return;
  const now = Date.now(), d = new Date(now), two = n => String(n).padStart(2, '0');
  const todayKey = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const base = { body: '', images: [], items: [], wave: [], duration: 0, pinned: false, folder: '', moved: 0 };
  const sampleMap = JSON.stringify({ v: 1, layout: 'both', root: { id: 'm0', t: 'Biology Exam', k: [{ id: 'm1', t: 'Cell structure', k: [{ id: 'm1a', t: 'Mitochondria' }, { id: 'm1b', t: 'Chloroplasts' }] }, { id: 'm2', t: 'Past papers' }, { id: 'm3', t: 'Flashcards' }] } });
  const demoNotes = S.lib.notes.map(n => (n.id === 'start-list' ? {
    ...n,
    items: n.items.map((i, idx) => (idx === 0 ? { ...i, done: true, completedAt: now - 1800_000 } : idx === 1 ? { ...i, due: now + 3 * 3600_000 } : i)),
  } : n));
  set({
    habits: starterHabits(true),
    notes: [
      { ...base, id: 'demo-note', kind: 'Text', title: 'Biology: the cell', body: '# Cell structure\n**Mitochondria** make ATP. Plant cells also have **chloroplasts** and a cell wall.\n\n1. Revise diagrams on page 48\n2. Practice past questions\n3. Review [[Study plan]] and [[Welcome to Dingo]]', created: now + 2, updated: now + 2, labels: ['Study'] },
      { ...base, id: 'demo-map', kind: 'Map', title: 'Study plan', map: sampleMap, created: now + 1, updated: now + 1, labels: ['Study'] },
      { ...base, id: 'demo-journal', kind: 'Text', title: d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), body: 'Great morning walk and 20 minutes of reading before work. Staying consistent this week feels effortless.', created: now + 3, updated: now + 3, labels: ['Journal'], journalDate: todayKey },
      ...demoNotes,
    ],
  });
  touched(); tell('remote');
}
/** Everything the app keeps in this person's Drive goes; then they're signed out. */
export async function eraseAll() {
  clearTimeout(timer); if (running) await running;
  clearTimeout(timer);
  const { drive } = S; S.drive = null;
  try {
    // an empty library with the time on it, so a copy on another device is emptied too and not sent back
    const l = S.lib, t = Math.max(after(l.erased), ...[...l.notes, ...l.files, ...l.folders, ...l.bin].map(x => Math.max(after(x.updated), after(x.moved), after(x.at)))), all = await drive.list(), lib = all.filter(f => f.name === LIBRARY);
    const body = new Blob([encode({ ...emptyLibrary(), erased: t })], { type: 'application/json' });
    if (lib.length) await drive.update(lib[0].id, body); else await drive.create(LIBRARY, body);
    for (const f of all) if (f.id !== lib[0]?.id) await drive.remove(f.id);
  } catch (e) { S.drive = drive; throw e; }
  signOut();
}
export const unsaved = () => !S.demo && (S.dirty || S.sending);
export async function signOut() {
  closing = true; clearTimeout(timer); clearTimeout(saver);
  lockVault();
  // the next person on this device starts with nothing of theirs
  if (!S.demo) try { localStorage.removeItem(ACCOUNT); for (const k of ['look', 'lock', 'words']) localStorage.removeItem('dingo.' + k); for (const k of Object.keys(localStorage)) if (k.startsWith(BASE)) localStorage.removeItem(k); } catch { /* nothing kept */ }
  S.dirty = S.sending = false;
  try { await wipe(); await caches.delete('shared-dingo'); } catch { /* nothing was kept */ }
  location.reload();
}
// signed out in another window: this one has nothing to show either
addEventListener('storage', e => { if (e.key === ACCOUNT && !e.newValue && S.account && !S.demo) { closing = true; S.dirty = S.sending = false; wipe().catch(() => {}).finally(() => location.reload()); } });

addEventListener('beforeunload', e => { if (unsaved() && !(installed && kept)) e.preventDefault(); });
addEventListener('pagehide', persist); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persist(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.drive && !['signin', 'newer'].includes(S.status)) sync(); });
addEventListener('online', () => { if (!S.account) return; gaveUp = false; if (!S.drive) { setStatus('signin'); if (installed) resume(); } else if (['failed', 'offline'].includes(S.status)) sync(); });
addEventListener('offline', () => { if (S.account && !S.drive) setStatus('offline'); });
setInterval(() => { if (S.drive && document.visibilityState === 'visible' && S.status === 'saved') sync(); }, 30_000);
