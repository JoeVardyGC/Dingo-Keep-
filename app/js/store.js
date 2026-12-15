// The notes on this device, every change made to them, and their round trips to Drive.
import { CLIENT_ID, SCOPE } from './config.js';
import { Drive } from './drive.js';
import { emptyLibrary, MEDIA, syncOnce } from './sync.js';
import { readMap } from './mind.js';
import { starter } from './starter.js';

export const S = { lib: emptyLibrary(), drive: null, account: null, demo: false, status: 'saved', dirty: false, sending: false };
export const STATUS = { loading: 'Opening your notes…', saving: 'Saving…', saved: 'Saved to Google Drive', failed: 'Can’t reach Google Drive. Try again', signin: 'Sign in to keep saving', newer: 'Reload to update the app' };
const media = new Map(), urls = new Map(), hooks = [];
let running = null, timer = 0, tokens = null;

/** Called with 'local' (changed here), 'remote' (changed by a sync), 'status', 'open' (signed in). */
export const watch = fn => hooks.push(fn);
const tell = what => hooks.forEach(f => f(what));

export const note = id => S.lib.notes.find(n => n.id === id);
export const folderOf = id => S.lib.folders.find(f => f.id === id);
export const fileOf = id => S.lib.files.find(f => f.id === id);
export const locked = n => S.lib.locked.includes(n.id);
export const uid = () => crypto.randomUUID();
/** Now, but always later than [t], so a change wins even when this computer's clock is behind. */
const after = t => Math.max(Date.now(), (t || 0) + 1);

// ---- changes -----------------------------------------------------------------------------------
function touched() { S.dirty = true; setStatus('saving'); clearTimeout(timer); timer = setTimeout(sync, 1200); tell('local'); }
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
export const isEmpty = n => !locked(n) && !n.title?.trim() && !n.body?.trim() && !(n.items || []).some(i => i.text.trim()) && !n.archived?.length && !n.images?.length && !n.audio;
/** Deletes a note; returns what puts it back. */
export function removeNote(id) {
  const n = note(id);
  if (!n) return () => {};
  set({ notes: S.lib.notes.filter(x => x.id !== id), deletedNotes: { ...S.lib.deletedNotes, [id]: after(n.updated) } });
  touched();
  return () => {
    set({ notes: [{ ...n, updated: after(S.lib.deletedNotes[id]) }, ...S.lib.notes.filter(x => x.id !== id)] });
    touched();
  };
}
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
export function removeFile(id) {
  const f = fileOf(id);
  if (!f) return () => {};
  set({ files: S.lib.files.filter(x => x.id !== id), deletedFiles: { ...S.lib.deletedFiles, [id]: after(f.updated) } }); touched();
  return () => { set({ files: [{ ...f, updated: after(S.lib.deletedFiles[id]) }, ...S.lib.files.filter(x => x.id !== id)] }); touched(); };
}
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

// ---- Drive -------------------------------------------------------------------------------------
const state = { get: () => S.lib, set: v => { S.lib = v; }, media };
export async function sync() {
  if (!S.drive) return;
  if (running) return running;
  clearTimeout(timer);
  S.sending = S.dirty; S.dirty = false;
  if (S.sending) setStatus('saving');
  const before = JSON.stringify(S.lib), opening = S.status === 'loading';
  running = (async () => {
    try {
      await syncOnce(S.drive, state);
      setStatus(S.dirty ? 'saving' : 'saved');
    } catch (e) {
      S.dirty = S.dirty || S.sending;
      setStatus(e.status === 401 ? 'signin' : e.message === 'newer-version' ? 'newer' : 'failed');
      console.warn('Sync:', e.message);
    }
    S.sending = false;
    if (opening || JSON.stringify(S.lib) !== before) tell('remote');
  })();
  await running;
  running = null;
  if (S.dirty && S.status !== 'signin' && S.status !== 'newer') timer = setTimeout(sync, S.status === 'failed' ? 15000 : 800);
}
function setStatus(s) { if (S.status !== s) { S.status = s; tell('status'); } }
export function mend() { if (S.status === 'signin') signIn(); else if (S.status === 'newer') location.reload(); else sync(); }

const TYPES = { wav: 'audio/wav', m4a: 'audio/mp4', mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg', aac: 'audio/aac', flac: 'audio/flac', mp4: 'audio/mp4', png: 'image/png', webp: 'image/webp', gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg', pdf: 'application/pdf' };
/** A picture or recording, fetched from Drive once. */
export function url(name) {
  if (!urls.has(name)) urls.set(name, (async () => {
    let blob = media.get(name);
    if (!blob) {
      const f = (await S.drive.list()).find(x => x.name === MEDIA + name);
      if (!f) throw new Error('missing');
      blob = await S.drive.blob(f.id);
    }
    return URL.createObjectURL(new Blob([blob], { type: TYPES[name.split('.').pop().toLowerCase()] || 'application/octet-stream' }));
  })().catch(e => { urls.delete(name); throw e; }));
  return urls.get(name);
}
/** Keeps a new file for the next sync; returns its name. */
export function keepMedia(blob, ext) {
  const name = `${uid()}.${ext}`;
  media.set(name, blob); urls.set(name, Promise.resolve(URL.createObjectURL(blob)));
  return name;
}

let say = () => {};
export const speakThrough = fn => { say = fn; };
const ACCOUNT = 'dingo.account';
export const remembered = () => { try { return localStorage.getItem(ACCOUNT) || ''; } catch { return ''; } };
export function signIn() {
  if (!CLIENT_ID) return say('Google sign-in isn’t set up for this web app yet.');
  if (!window.google?.accounts) return say('Google didn’t load. Check your connection, then reload the page.');
  tokens ||= google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID, scope: SCOPE,
    callback: async r => {
      if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return say('Allow access to the app’s Drive folder to open your notes.');
      const next = new Drive(r.access_token);
      try {
        const user = await next.user();
        // a different account must never receive this one's notes
        if (S.account && S.account !== user.emailAddress) return say(`Sign in as ${S.account} to save these notes.`);
        try { localStorage.setItem(ACCOUNT, user.emailAddress); } catch { /* they choose the account again next time */ }
        await start(next, user.emailAddress);
      } catch { say('Couldn’t reach Google Drive. Try again.'); }
    },
    error_callback: () => say('Sign-in was closed before it finished.'),
  });
  tokens.requestAccessToken({ prompt: S.account || remembered() ? '' : 'select_account', login_hint: S.account || remembered() || undefined });
}
export async function start(drive, who, demo = false) {
  const first = !S.account;
  Object.assign(S, { drive, account: who, demo });
  if (first) { S.status = 'loading'; tell('open'); }
  await sync();
  // whoever deleted the first cards doesn't get them back
  if (!first || S.status !== 'saved' || S.lib.deletedNotes['start-list']) return;
  const held = note('start-list'), old = note('start-note'), bare = !S.lib.notes.length && !S.lib.files.length;
  if (held && !held.items.some(i => i.id === '1')) return;
  const guide = !bare || S.lib.deletedFiles['start-pdf'] ? null : await fetch('assets/welcome.pdf').then(r => (r.ok ? r.blob() : null)).catch(() => null), now = Date.now();
  // someone with notes already gets only the list; the first version's list and note give way to these, unless they've been written in
  const cards = starter(keepMedia).filter(n => n.id === 'start-list' || (bare && !S.lib.deletedNotes[n.id]));
  set({ notes: [...cards.map(n => (held && n.id === 'start-list' ? { ...n, updated: after(held.updated), folder: held.folder, moved: held.moved } : n)), ...S.lib.notes.filter(n => n.id !== 'start-list' && !(n === old && n.updated <= n.created))],
    ...(old && old.updated <= old.created ? { deletedNotes: { ...S.lib.deletedNotes, 'start-note': after(old.updated) } } : {}) });
  if (guide) set({ files: [{ id: 'start-pdf', name: 'Welcome to Dingo.pdf', media: keepMedia(guide, 'pdf'), size: guide.size, starred: false, folder: '', created: now, updated: now, opened: now }, ...S.lib.files] });
  touched(); tell('remote'); if (!held) tell('new');
}
/** Everything the app keeps in this person's Drive goes; then they're signed out. */
export async function eraseAll() {
  clearTimeout(timer); if (running) await running;
  clearTimeout(timer);
  const { drive } = S; S.drive = null;
  try { for (const f of await drive.list()) await drive.remove(f.id); } catch (e) { S.drive = drive; throw e; }
  signOut();
}
export const unsaved = () => !S.demo && (S.dirty || S.sending);
export function signOut() {
  // the next person on this device starts with nothing of theirs
  if (!S.demo) try { localStorage.removeItem(ACCOUNT); for (const k of ['look', 'lock', 'words']) localStorage.removeItem('dingo.' + k); } catch { /* nothing kept */ }
  S.dirty = S.sending = false; location.reload();
}

addEventListener('beforeunload', e => { if (unsaved()) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.drive && !['signin', 'newer'].includes(S.status)) sync(); });
addEventListener('online', () => { if (S.drive && S.status === 'failed') sync(); });
setInterval(() => { if (S.drive && document.visibilityState === 'visible' && S.status === 'saved') sync(); }, 30_000);
