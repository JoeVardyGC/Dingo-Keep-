// The notes' format in Drive and the rules two devices meet by. The phone app follows the same
// rules (cloud/CloudBackup.kt, CloudFormat.merge): change both together.
export const LIBRARY = 'library.json';
export const MEDIA = 'media-';
const FORMAT = 'artefact-cloud', VERSION = 1, DAY = 86_400_000;
/** How long the recycle bin keeps a thing. */
export const KEPT_DAYS = 30;

export const emptyLibrary = () => ({ notes: [], folders: [], files: [], habits: [], locked: [], deletedNotes: {}, deletedFolders: {}, deletedFiles: {}, deletedHabits: {}, bin: [], cleared: {} });
const list = v => (Array.isArray(v) ? v : []);
const times = v => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).map(([k, t]) => [k, Number(t) || 0]));

/** Reads library.json. Throws rather than guess: a file that can't be read must never be written over. */
export function decode(text) {
  const o = JSON.parse(text);
  if (o.format !== FORMAT) throw new Error('not-a-backup');
  if (o.version > VERSION) throw new Error('newer-version');
  return {
    notes: list(o.notes).filter(n => n && n.id), folders: list(o.folders).filter(f => f && f.id),
    files: list(o.files).filter(f => f && f.id), deletedFiles: times(o.deletedFiles),
    habits: list(o.habits).filter(x => x && x.id), deletedHabits: times(o.deletedHabits),
    locked: list(o.locked).map(String), deletedNotes: times(o.deletedNotes), deletedFolders: times(o.deletedFolders),
    bin: list(o.bin).filter(b => b && b.id && b.item), cleared: times(o.cleared), ...(Number(o.erased) ? { erased: Number(o.erased) } : {}),
    ...(o.look && typeof o.look === 'object' ? { look: o.look } : {}),
  };
}

export const encode = (lib, savedAt = Date.now()) => JSON.stringify({ format: FORMAT, version: VERSION, savedAt, ...lib });

/** What a person wrote in a note, leaving out where it sits and when it was opened. */
const CONTENT = ['kind', 'title', 'body', 'items', 'images', 'audio', 'duration', 'map', 'vault'];
const content = n => JSON.stringify(CONTENT.map(k => n[k] ?? null));
/** The id of the copy kept when two devices changed one note: the same on every try, so it is made once. */
export const copyId = (id, at) => `${id}~${at}`;
export const isCopy = n => typeof n?.id === 'string' && n.id.includes('~') && !!n.copyOf;

const latest = (a, b) => { const out = { ...a }; for (const [id, t] of Object.entries(b)) out[id] = Math.max(out[id] || 0, t); return out; };
const changed = f => f.updated || f.created || 0;

/** What [lib] holds from after everything was deleted at [t]: an old copy must not bring the rest back. */
function since(lib, t) {
  if (!t || lib.erased === t) return lib;
  const { look, ...rest } = lib, newer = x => Math.max(changed(x), x.moved || 0) > t, late = o => Object.fromEntries(Object.entries(o || {}).filter(([, at]) => at > t));
  return { ...rest, erased: t, notes: lib.notes.filter(newer), folders: lib.folders.filter(newer), files: list(lib.files).filter(newer), habits: list(lib.habits).filter(newer), bin: list(lib.bin).filter(b => b.at > t),
    deletedNotes: late(lib.deletedNotes), deletedFolders: late(lib.deletedFolders), deletedFiles: late(lib.deletedFiles), deletedHabits: late(lib.deletedHabits), cleared: late(lib.cleared), ...(look?.updated > t ? { look } : {}) };
}
/**
 * Two copies of the notes as one. For each note the later edit wins, and its folder is the later
 * move's; a delete wins over any edit made before it. On a tie `theirs` (what Drive holds) wins,
 * so every device settles on the same answer.
 *
 * `base` is this device's record of each note as Drive last had it ({ id: updated }). When this
 * device and Drive have both changed a note's words since then, neither edit is thrown away: the
 * later one stays as the note, and the earlier one is kept beside it as a copy.
 */
export function merge(mine, theirs, now = Date.now(), base = null) {
  const erased = Math.max(mine.erased || 0, theirs.erased || 0);
  mine = since(mine, erased); theirs = since(theirs, erased);
  const deletedNotes = latest(mine.deletedNotes, theirs.deletedNotes);
  const deletedFolders = latest(mine.deletedFolders, theirs.deletedFolders);
  const join = (a, b, pick) => {
    const other = new Map(b.map(x => [x.id, x]));
    const out = a.map(x => { const y = other.get(x.id); other.delete(x.id); return y ? pick(x, y) : x; });
    return out.concat([...other.values()]);
  };
  const folders = join(mine.folders, theirs.folders, (a, b) => (changed(a) > changed(b) ? a : b))
    .filter(f => !(deletedFolders[f.id] >= changed(f)));
  const here = new Set(folders.map(f => f.id));
  const copies = [], lockedCopies = [];
  const lockedIds = new Set([...list(mine.locked), ...list(theirs.locked)].map(String));
  const notes = join(mine.notes, theirs.notes, (a, b) => {
    const win = (a.updated || 0) > (b.updated || 0) ? a : b, lose = win === a ? b : a;
    const move = (a.moved || 0) > (b.moved || 0) ? a : b;
    const was = base?.[a.id];
    if (was !== undefined && (a.updated || 0) > was && (b.updated || 0) > was && a.updated !== b.updated && content(a) !== content(b)) {
      const id = copyId(a.id, lose.updated || 0);
      copies.push({ ...lose, id, copyOf: a.id, title: `${lose.title || ''}${lose.title ? ' ' : ''}(earlier edit)`, pinned: false,
        folder: move.folder || '', moved: move.moved || 0, updated: (win.updated || 0) + 1 });
      if (lockedIds.has(a.id)) lockedCopies.push(id);
    }
    return { ...win, folder: move.folder || '', moved: move.moved || 0 };
  });
  const have = new Set(notes.map(n => n.id));
  for (const c of copies) if (!have.has(c.id) && !(deletedNotes[c.id] >= 0)) { notes.push(c); have.add(c.id); }
  const kept = notes.filter(n => !(deletedNotes[n.id] >= (n.updated || 0)))
    // a note in a deleted folder goes back to the desk
    .map(n => (n.folder && !here.has(n.folder) && deletedFolders[n.folder] ? { ...n, folder: '' } : n));
  const deletedFiles = latest(mine.deletedFiles, theirs.deletedFiles);
  const files = join(mine.files, theirs.files, (a, b) => ({ ...(changed(a) > changed(b) ? a : b), opened: Math.max(a.opened || 0, b.opened || 0) }))
    .filter(f => !(deletedFiles[f.id] >= changed(f)))
    .map(f => (f.folder && !here.has(f.folder) && deletedFolders[f.folder] ? { ...f, folder: '' } : f));
  const deletedHabits = latest(mine.deletedHabits || {}, theirs.deletedHabits || {});
  const mergeHabit = (a, b) => {
    const base = changed(a) > changed(b) ? a : b;
    const logs = {}, logAt = {};
    const days = new Set([...Object.keys(a.logs || {}), ...Object.keys(b.logs || {}), ...Object.keys(a.logAt || {}), ...Object.keys(b.logAt || {})]);
    for (const d of days) {
      const ta = a.logAt?.[d] || (d in (a.logs || {}) ? changed(a) : 0);
      const tb = b.logAt?.[d] || (d in (b.logs || {}) ? changed(b) : 0);
      const pickA = ta > tb;
      const val = pickA ? a.logs?.[d] : b.logs?.[d];
      const at = Math.max(ta, tb);
      if (at) logAt[d] = at;
      if (val) logs[d] = val;
    }
    return { ...base, logs, logAt, updated: Math.max(changed(a), changed(b)) };
  };
  const habits = join(list(mine.habits), list(theirs.habits), mergeHabit).filter(x => !(deletedHabits[x.id] >= changed(x)));
  // the bin lets go of what was put back, deleted for good, or has been there long enough
  const live = new Set([...kept, ...files].map(x => x.id)), cleared = latest(mine.cleared || {}, theirs.cleared || {});
  const bin = join(list(mine.bin), list(theirs.bin), (a, b) => (a.at > b.at ? a : b)).filter(b => !live.has(b.id) && !(cleared[b.id] >= b.at) && now - b.at < KEPT_DAYS * DAY);
  const ids = new Set([...kept, ...bin].map(n => n.id));
  const look = (mine.look?.updated || 0) > (theirs.look?.updated || 0) ? mine.look : theirs.look;
  return { ...(look ? { look } : {}), ...(erased ? { erased } : {}), bin, cleared, notes: kept, folders, files, habits, deletedFiles, deletedHabits, locked: [...theirs.locked, ...lockedCopies.filter(id => !theirs.locked.includes(id))].filter(id => ids.has(id)), deletedNotes, deletedFolders };
}

const tidy = v => (Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined && v[k] !== '' && v[k] !== 0).map(k => [k, tidy(v[k])])) : v);
const print = lib => JSON.stringify(tidy({ ...lib, notes: Object.fromEntries(lib.notes.map(n => [n.id, n])), folders: Object.fromEntries(lib.folders.map(f => [f.id, f])), files: Object.fromEntries(lib.files.map(f => [f.id, f])), habits: Object.fromEntries(list(lib.habits).map(x => [x.id, x])), bin: Object.fromEntries(list(lib.bin).map(b => [b.id, b])), locked: [...lib.locked].sort() }));
/** Whether two copies hold the same notes, whatever their order. */
export const same = (a, b) => print(a) === print(b);

export const plainName = n => typeof n === 'string' && n !== '' && n !== '.' && n !== '..' && !/[\\/]/.test(n) && !n.endsWith('.part');
/** The pictures and recordings the notes use, those in the recycle bin too. */
export function mediaNames(lib) {
  const out = new Set();
  const binned = type => list(lib.bin).filter(b => b.type === type).map(b => b.item);
  for (const n of [...lib.notes, ...binned('note')]) { list(n.images).forEach(i => out.add(i)); if (n.audio) out.add(n.audio); }
  for (const f of lib.folders) if (f.icon?.includes('.')) out.add(f.icon);
  for (const f of [...list(lib.files), ...binned('file')]) if (f.media) out.add(f.media);
  if (lib.look?.pictureName) out.add(lib.look.pictureName);
  return new Set([...out].filter(plainName));
}

const stamp = files => files.map(f => f.id + ':' + f.version).join();
/** The last library.json read, by its id and version: one Drive hasn't changed isn't downloaded again. */
let seen = { key: '', text: '', drive: null };
async function read(drive, f) {
  const key = f.version ? f.id + ':' + f.version : '';
  // the words are kept, not the notes made of them, so nothing done to the notes can change what was read
  const text = key && seen.key === key && seen.drive === drive ? seen.text : await drive.text(f.id);
  const lib = decode(text);
  if (key) seen = { key, text, drive };
  return lib;
}

/**
 * One round with Drive: take in what others changed, then send what this device changed.
 * `state.get()` / `state.set(lib)` is this device's copy, `state.media` its new files (name → Blob).
 * `state.base()` and `state.synced(lib)` (both optional) keep this device's record of what Drive holds.
 * Drive can't refuse a write that crossed another's, so the file's version is checked just before
 * writing, and a lost change is simply sent again next round: the rules give the same answer each time.
 */
export async function syncOnce(drive, state) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const files = (await drive.list()).sort((a, b) => (a.id < b.id ? -1 : 1));
    const held = files.filter(f => f.name === LIBRARY);
    let theirs = null;
    for (const f of held) { const lib = await read(drive, f); theirs = theirs ? merge(theirs, lib) : lib; }
    const next = theirs ? merge(state.get(), theirs, Date.now(), state.base?.() || null) : state.get();
    if (theirs) state.set(next);

    const remote = new Set(files.map(f => f.name));
    const wanted = mediaNames(next);
    for (const [name, blob] of [...state.media]) {
      if (wanted.has(name) && !remote.has(MEDIA + name)) await drive.create(MEDIA + name, blob);
      if (wanted.has(name)) state.media.delete(name);
    }
    if (held.length !== 1 || !same(next, theirs)) {
      const now = (await drive.list()).filter(f => f.name === LIBRARY).sort((a, b) => (a.id < b.id ? -1 : 1));
      if (stamp(now) !== stamp(held)) continue;
      const body = new Blob([encode(next)], { type: 'application/json' });
      if (held.length) await drive.update(held[0].id, body); else await drive.create(LIBRARY, body);
      for (const extra of held.slice(1)) await drive.remove(extra.id);
    }
    state.synced?.(next);
    // media no note uses goes after a day: another device may have sent it just ahead of its note
    for (const f of files) {
      if (f.name.startsWith(MEDIA) && !wanted.has(f.name.slice(MEDIA.length)) && Date.now() - Date.parse(f.modifiedTime) > DAY) await drive.remove(f.id).catch(() => {});
    }
    return;
  }
  throw new Error('busy');
}
