// The desk: header, shelves, cards and the dock (ui/home/*.kt).
import { add, addFolder, changeFolder, folderOf, installed, keepMedia, locked, mend, move, note, patch, removeFolder, removeNote, S, signIn, STATUS, tick, url, whyNot } from './store.js';
import { canInstall, install } from './install.js';
import { $, askText, candy, circle, clock, count, dialog, faceOf, glyph, h, icon, isDark, lens, menu, menuOpen, photo, pickFiles, pill, prefs, saveAs, setPref, sheet, shortDate, shrink, titleOf, toast, words } from './ui.js';
import { back, go, nav, swap } from './nav.js';
import { mapPicture, readMap } from './mind.js';
import { importSound, play, playing, recording, startRecording } from './recorder.js';
import { thoughtFor } from './thoughts.js';
import { lookInside, progress, within } from './inside.js';
import { mascot } from './mascot.js';
import { allLabels, extras, marks, reminders, wears } from './keep.js';
import { collection, docCard, fileMenu, openFile, openIt, pdfs, recent, recentCard } from './files.js';
import { isVaulted } from './vault.js';

export const SHELVES = {
  All: ['All', 'Your Desk'], Notes: ['Notes', 'Your Notes'], Todo: ['To-Do', 'To-Do Lists'], Pdfs: ['PDFs', 'Your PDFs'], Images: ['Images', 'Your Images'],
  Audio: ['Audio', 'Voice Notes'], Folders: ['Folders', 'Your Folders'],
};
const EMPTY = {
  All: ['A clean desk', 'Jot down a thought, a plan, anything at all.', 'square', 'New note', () => newNote('Text')],
  Notes: ['A clean desk', 'Jot down a thought, a plan, anything at all.', 'square', 'New note', () => newNote('Text')],
  Todo: ['No lists yet', 'Shopping, packing, today’s jobs: tick them off right on the card.', 'clover', 'To-do list', () => newNote('List')],
  Pdfs: ['No PDFs yet', 'Open one, scan a paper, or turn photos into a PDF.', 'square', 'Open file', () => openFile()],
  Images: ['No pictures yet', 'Add photos to a note and they gather here.', 'flower', 'New note', () => newNote('Text')],
  Audio: ['Say something', 'Tap the microphone and talk. Your voice notes go to your own Drive.', 'circle', 'Record a voice note', () => record()],
  Archive: ['The archive is empty', 'Archive a note from its menu when you’re done with it. It leaves your desk, but you can still find it here and in search.', 'square', 'Back to your desk', () => swap({ shelf: 'All' })],
  Reminders: ['No reminders', 'Open a note’s menu and choose Remind me.', 'circle', 'New note', () => newNote('Text')],
  Folders: ['No folders yet', 'Keep related notes together in a folder.', 'blob', 'New folder', () => nameFolder()],
};
const NOLABEL = ['Nothing with this label', 'Open a note’s menu and choose Labels to add it.', 'square', 'Back to your desk', () => swap({ shelf: 'All' })];
/** The desk's heading for a shelf: a label's own name for a label. */
const headOf = k => (k.startsWith('label:') ? k.slice(6) : { Archive: 'Archive', Reminders: 'Reminders' }[k] || SHELVES[k][1]);
const ICONS = ['📁', '📚', '📝', '🎓', '🔬', '🧪', '📐', '🧮', '🧠', '💡', '🎨', '🎵', '💼', '🏠', '✈️', '❤️'];
let find = '', dragged = false;
/** The button beside +: [label, icon, what it does]. */
export const SHORTCUTS = { Voice: ['Voice note', 'mic', () => record()], Scan: ['New scan', 'file-scan', () => go({ tool: { name: 'scan' } })], Qr: ['QR scanner', 'qr-code', () => go({ tool: { name: 'qr' } })], Note: ['New note', 'square-pen', () => newNote('Text')], List: ['To-do list', 'list-checks', () => newNote('List')], None: ['None', '', null] };
export const shelvesInOrder = () => { const all = Object.keys(SHELVES), mine = prefs.shelves.filter(k => all.includes(k)); return [...mine, ...all.filter(k => !mine.includes(k))]; };
/** Where each step of the first list is tried. */
const TRY = { theme: () => go({ settings: 'look' }), wallpaper: () => go({ settings: 'look' }), home: () => go({ settings: 'home' }), name: () => dispatchEvent(new Event('nameme')), thought: () => go({ page: 'thoughts' }), voice: () => record(), map: () => newNote('Map'), scan: () => go({ tool: { name: 'scan' } }) };

export const newNote = (kind, fields = {}) => go({ note: add(kind, { folder: nav.page === 'desk' ? nav.folder : '', ...fields }).id });
export const record = () => startRecording(drawDock);

// ---- what is on the desk -------------------------------------------------------------------------
const sorted = list => [...list].sort((a, b) => (Number(!!b.pinned) - Number(!!a.pinned)) || b.updated - a.updated);
function items() {
  const { notes, folders } = S.lib, every = sorted(notes), all = every.filter(n => !n.filed), of = n => ({ key: 'n:' + n.id, n }), fold = f => ({ key: 'f:' + f.id, f }), doc = d => ({ key: 'd:' + d.id, d });
  const q = find.trim().toLowerCase();
  if (q) return every.filter(n => (locked(n) || isVaulted(n) ? faceOf(n) : [n.title, n.body, ...(n.items || []).map(i => i.text), ...(n.labels || [])].join('\n')).toLowerCase().includes(q)).map(of).concat(recent().filter(f => f.name.toLowerCase().includes(q) || within(f, q)).map(doc));
  if (nav.folder) return all.filter(n => n.folder === nav.folder).map(of).concat(recent().filter(f => f.folder === nav.folder).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map(doc));
  if (nav.shelf.startsWith('label:')) return all.filter(n => wears(n, nav.shelf.slice(6))).map(of);
  switch (nav.shelf) {
    case 'Archive': return every.filter(n => n.filed).sort((a, b) => b.filed - a.filed).map(of);
    case 'Reminders': return reminders().map(of);
    case 'Notes': return all.filter(n => n.kind === 'Text' || n.kind === 'Map').map(of);
    case 'Todo': return all.filter(n => n.kind === 'List').map(of);
    case 'Audio': return all.filter(n => n.kind === 'Voice').map(of);
    case 'Folders': return folders.map(fold);
    case 'Pdfs': { const list = pdfs(); return list.length ? [{ key: 'files' }, { key: 'pdf' }, ...list.map(doc)] : []; }
    case 'Images': return pictures().map(p => ({ key: 'p:' + p.name, p }));
    default: {
      const out = all.filter(n => !n.folder).map(of), pics = pictures();
      const put = (at, ...x) => out.splice(Math.min(at, out.length), 0, ...x), rows = recent();
      if (!all.length && !folders.length && !rows.length && !prefs.thought && !S.lib.bin.length && !(S.lib.habits || []).length) return [];
      // the phone's places for them: Recent second, Files fourth, the pictures after it, Pdf seventh
      if (rows.length) put(1, { key: 'recent', rows });
      put(3, { key: 'files' }); if (pics.length) put(4, { key: 'highlights', pics }); put(6, { key: 'pdf' }); if (prefs.thought) put(2, { key: 'thought' }); if ((S.lib.habits || []).length) put(2, { key: 'habits' }); put(2, ...folders.map(fold)); if (S.lib.bin.length) out.push({ key: 'bin' });
      if (greeting()) out.unshift({ key: 'hello' });
      return out;
    }
  }
}
export const pictures = () => sorted(S.lib.notes).filter(n => n.images?.length && !locked(n) && !n.filed).sort((a, b) => b.updated - a.updated).flatMap(n => n.images.map(name => ({ n, name })));
const orderKey = () => (nav.folder ? 'folder_' + nav.folder : nav.shelf);
/** The owner's own order, with anything new in front. */
function inOrder(list) {
  const saved = find ? null : prefs.order[orderKey()];
  if (!saved) return list;
  const at = new Map(saved.map((k, i) => [k, i]));
  return [...list.filter(x => !at.has(x.key)), ...list.filter(x => at.has(x.key)).sort((a, b) => at.get(a.key) - at.get(b.key))];
}

// ---- cards ---------------------------------------------------------------------------------------
const TONES = ['sky', 'peach', 'sage', 'blush', 'butter', 'orchid', 'lavender'];
const NOTE_TINTS = ['sky', 'sage', 'lavender', 'peach', 'rose', 'amber'];
/** Java's String.hashCode, so a folder wears the same colour here as on the phone. */
const hashOf = id => { let x = 0; for (let i = 0; i < id.length; i++) x = (Math.imul(31, x) + id.charCodeAt(i)) | 0; return x; };
const toneOf = id => TONES[((hashOf(id) % 7) + 7) % 7];
/** Subtle frosted tint for a text note: explicit pick, else grouped by its first label, else by its id. */
export const noteTintOf = n => {
  if (n.tint === 'paper') return '';
  if (NOTE_TINTS.includes(n.tint)) return ' nt-' + n.tint;
  const seed = (n.labels?.[0] || n.id || '').toLowerCase();
  let x = 2166136261;
  for (let i = 0; i < seed.length; i++) x = Math.imul(x ^ seed.charCodeAt(i), 16777619);
  x = Math.imul(x ^ (x >>> 16), 2246822507) >>> 0;
  return ' nt-' + NOTE_TINTS[x % NOTE_TINTS.length];
};
export function pickNoteTint(id) {
  const cur = note(id), opts = [
    ['', 'Auto', 'linear-gradient(135deg,#93c5fd,#c4b5fd,#fdba8c)'],
    ['paper', 'White', '#f4f6fc'],
    ['sky', 'Sky', '#bfdbfe'],
    ['sage', 'Sage', '#a7f3d0'],
    ['lavender', 'Lavender', '#ddd6fe'],
    ['peach', 'Peach', '#fed7aa'],
    ['rose', 'Rose', '#fecdd3'],
    ['amber', 'Amber', '#fde68a'],
  ];
  const d = sheet('Card color', faceOf(cur), [
    h('div', { className: 'tint-grid' }, opts.map(([val, label, bg]) => h('button', {
      type: 'button', className: 'tint-opt' + ((cur.tint || '') === val ? ' on' : ''),
      onclick: () => { patch(id, { tint: val }); dispatchEvent(new CustomEvent('notemeta', { detail: id })); d.close(); },
    }, h('i', { style: `background:${bg}` }), h('span', {}, label)))),
  ]);
}
function card(it) {
  const files = () => go({ page: 'files', folder: '' });
  const e = it.key === 'hello' ? helloCard() : it.key === 'thought' ? open(thoughtOfDay(), 'Thought of the day', () => go({ page: 'thoughts' })) : it.key === 'habits' ? open(habitCard(), 'Habits', () => go({ page: 'habits' })) : it.d ? docFound(it.d) : it.rows ? open(recentCard(it.rows, chip), 'Recent files', files) : it.key === 'files' ? open(collection('Files', 'butter'), 'Files', files)
    : it.key === 'pdf' ? open(collection('PDFs', 'orchid'), 'PDFs', () => (nav.shelf === 'Pdfs' ? files() : swap({ shelf: 'Pdfs' }))) : it.key === 'bin' ? open(binCard(), 'Recycle bin', () => go({ page: 'bin' })) : it.f ? folderCard(it.f) : it.p ? pictureCard(it.p) : it.pics ? highlights(it.pics) : noteCard(it.n);
  e.dataset.key = it.key; if (it.n) { const m = marks(it.n); if (m) e.append(m); }
  if (it.n) hold(e, at => noteMenu(it.n.id, at)); else if (it.f) hold(e, at => folderMenu(it.f.id, at)); else if (it.d) hold(e, at => fileMenu(it.d.id, at)); else hold(e);
  return e;
}
function docFound(d) { const w = find && within(d, find); return open(docCard(d, toneOf(d.id), w), d.name + (w ? `, page ${w.page}` : ''), () => openIt(d, w ? find.trim() : '')); }
const open = (e, label, act) => {
  Object.assign(e, { tabIndex: 0, ariaLabel: label }); e.setAttribute('role', 'button');
  e.addEventListener('click', () => { if (!dragged) act(); });
  e.addEventListener('keydown', k => { if (k.target === e && (k.key === 'Enter' || k.key === ' ')) { k.preventDefault(); act(); } });
  return e;
};
const pinMark = n => n.pinned && h('span', { className: 'pinned', title: 'Pinned' }, icon('pin', 14));
function noteCard(n) {
  const name = faceOf(n), show = () => go({ note: n.id });
  if (locked(n)) return open(h('article', { className: 'card note t-paper' + noteTintOf(n) }, h('h3', {}, name), h('p', { className: 'lockrow' }, icon('lock', 16), 'Locked'), h('time', {}, shortDate(n.updated)), pinMark(n)), name, show);
  if (isVaulted(n)) return open(h('article', { className: 'card note t-paper vaulted' + noteTintOf(n) }, h('h3', {}, name), h('p', { className: 'lockrow' }, icon('lock', 16), 'End-to-end encrypted'), h('time', {}, shortDate(n.updated)), pinMark(n)), `${name}, encrypted`, show);
  if (n.kind === 'Voice') return voiceCard(n);
  if (n.kind === 'List') {
    const now = Date.now(), all = (n.items || []).filter(i => i.text.trim());
    const overdueCount = all.filter(i => !i.done && i.due > 0 && i.due < now).length;
    const pills = all.slice(0, 4).map(i => {
      const over = !i.done && i.due > 0 && i.due < now;
      return h('button', { className: 'check' + (i.done ? ' done' : '') + (over ? ' overdue' : ''), role: 'checkbox', ariaChecked: String(i.done), onclick: e => { e.stopPropagation(); if (dragged) return; const go1 = n.id === 'start-list' && !i.done && !e.target.closest('i') && TRY[i.id]; if (go1) go1(); else tick(n.id, i.id); } },
        h('i', {}, i.done && icon('check', 14)), h('span', {}, i.text));
    });
    return open(h('article', { className: 'card list t-sage' }, h('h3', {}, titleOf(n)), pills, overdueCount > 0 && h('p', { className: 'more overdue-more' }, icon('clock', 12), count(overdueCount, 'overdue', 'overdue')), all.length > 4 && h('p', { className: 'more' }, `${all.length - 4} more`), !all.length && h('p', { className: 'more' }, 'Nothing on it yet'), pinMark(n)), name, show);
  }
  if (n.kind === 'Map') {
    const well = h('div', { className: 'well' });
    requestAnimationFrame(() => { if (well.clientWidth) well.append(mapPicture(readMap(n.map), well.clientWidth, 92, isDark())); });
    return open(h('article', { className: 'card map t-lavender' }, h('small', {}, icon('list-tree', 14), 'Mind map'), well, h('h3', {}, name), pinMark(n)), name, show);
  }
  const body = (n.title?.trim() ? n.body || '' : (n.body || '').split('\n').slice(1).join('\n')).split('\n').map(l => l.replace(/^# /, '')).filter(l => l.trim()).join('\n').slice(0, 640);
  return open(h('article', { className: 'card note t-paper' + noteTintOf(n) }, h('h3', {}, name), body && h('p', {}, words(body)), n.images?.length > 0 && photo(n.images[0]), h('time', {}, shortDate(n.updated)), pinMark(n)), name, show);
}
/** For someone's first two days, or until they close it. */
const greeting = () => prefs.greeted && Date.now() - prefs.greeted < 2 * 864e5;
const helloCard = () => h('article', { className: 'card hello-card' },
  h('button', { className: 'card-hit', ariaLabel: prefs.name ? `Welcome, ${prefs.name}. Edit your name` : 'Welcome. Add your name', onclick: () => { if (!dragged) dispatchEvent(new Event('nameme')); } }),
  h('button', { className: 'shut', ariaLabel: 'Close the welcome', onclick: e => { e.stopPropagation(); setPref({ greeted: 1 }); drawCards(); } }, icon('x', 16)),
  h('img', { className: 'star', src: 'assets/img/star.svg', alt: '', draggable: false }),
  h('p', {}, 'Welcome,'), h('h3', { className: prefs.name.split(' ').some(w => w.length > 10) ? 'longer' : prefs.name.split(' ').some(w => w.length > 7) ? 'long' : '' }, prefs.name || 'friend'), h('small', {}, prefs.name ? 'This desk is yours. Tap + to add something.' : 'Tap here to add your name.'));
/** Here only while something waits in it. */
const binCard = () => h('article', { className: 'card folder collection bincard t-peach' }, icon('trash-2', 58), h('h3', {}, 'Bin'), h('small', {}, count(S.lib.bin.length, 'thing', 'things') + ' you deleted'));
/** The app's own thought, a new one every day. */
function thoughtOfDay() { const [quote, more] = thoughtFor(); return h('article', { className: 'card note t-paper daily' }, h('h3', {}, 'Thought of the day'), h('p', {}, `“${quote}”`), h('p', { className: 'under' }, more.replaceAll('**', '')), h('time', {}, shortDate(Date.now()))); }
/** Compact Habits summary card on the Desk when the user has active habits. */
function habitCard() {
  const list = S.lib.habits || [], now = new Date(), todayDow = now.getDay(), two = n => String(n).padStart(2, '0'), dows = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const keyOf = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const sched = (hb, d) => (hb.repeat === 'weekdays' ? d.getDay() >= 1 && d.getDay() <= 5 : hb.repeat === 'weekends' ? d.getDay() === 0 || d.getDay() === 6 : hb.repeat === 'custom' && hb.days?.length ? hb.days.includes(d.getDay()) : true);
  const dueOn = (hb, d) => sched(hb, d) && Number(hb.logs?.[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`]) !== -1;
  const doneOn = (hb, k) => Number(hb.logs?.[k] || 0) >= (hb.mode === 'count' ? Math.max(1, Number(hb.target) || 1) : 1);
  const key = keyOf(now), due = list.filter(x => dueOn(x, now)), done = due.filter(x => doneOn(x, key)).length;
  const dots7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayDow + i), k = keyOf(d), future = i > todayDow;
    const dd = future ? [] : list.filter(x => dueOn(x, d)), dn = dd.filter(x => doneOn(x, k)).length;
    const cls = future || !dd.length || dn === 0 ? 'empty' : dn < dd.length ? 'l2' : 'l4';
    return h('div', { className: 'habitcard-day' + (i === todayDow ? ' now' : '') },
      h('i', { className: 'hb-px ' + cls + (i === todayDow ? ' now' : '') }),
      h('span', {}, dows[i]));
  });
  return h('article', { className: 'card habitcard t-paper' },
    h('div', { className: 'habitcard-top' },
      h('small', {}, icon('circle-dot', 14), 'Habits'),
      h('span', { className: 'habitcard-pill' + (done === due.length && due.length ? ' done' : '') }, done === due.length && due.length ? 'Done' : `${due.length - done} left`)),
    h('div', { className: 'habitcard-num' }, h('h3', {}, `${done}/${due.length}`), h('p', {}, done === due.length && due.length ? 'All done today' : 'today’s progress')),
    h('div', { className: 'habitcard-dots', ariaHidden: 'true' }, dots7));
}
const TEXTURE = [0.94, 1, 0.9, 1, 0.96, 1, 0.92];
export function voiceCard(n) {
  const w = n.wave?.length ? n.wave : [0.5], bars = Array.from({ length: 15 }, (_, i) => {
    const v = w[Math.min(w.length - 1, Math.floor((i + 0.5) / 15 * w.length))];
    return h('i', { style: `height:${46 * (0.26 + 0.74 * Math.sqrt(Math.sin(Math.PI * (i + 0.5) / 15))) * TEXTURE[i % 7] * (0.78 + 0.22 * v)}px` });
  });
  const e = h('article', { className: 'card voice', data: { voice: n.id } }, h('header', {}, h('b', { className: 'play' }), h('span', {}, titleOf(n)), h('small', {}, clock(n.duration || 0))), h('div', { className: 'bars' }, bars), pinMark(n));
  open(e, 'Play ' + titleOf(n), () => play(n.id)); showPlaying(e);
  return e;
}
function showPlaying(e) {
  const mine = playing.id === e.dataset.voice;
  e.classList.toggle('on', mine && playing.on); e.classList.toggle('busy', mine);
  e.querySelectorAll('.bars i').forEach((b, i) => b.classList.toggle('past', mine && (i + 0.5) / 15 <= playing.at));
}
addEventListener('voiceplay', () => document.querySelectorAll('[data-voice]').forEach(showPlaying));
function folderCard(f) {
  return open(h('article', { className: `card folder t-${toneOf(f.id)}` }, glyph(f, f.icon?.includes('.') ? 64 : 56), h('h3', {}, f.name), h('small', {}, count([...S.lib.notes, ...S.lib.files].filter(n => n.folder === f.id && !n.filed).length, 'item', 'items'))), f.name, () => go({ folder: f.id }));
}
const chip = (label, name, act) => h('button', { className: 'photochip', onclick: e => { e.stopPropagation(); if (!dragged) act(); } }, name && icon(name, 16), label);
function highlights(pics) {
  const first = pics[0], all = () => swap({ shelf: 'Images' });
  return open(h('article', { className: 'card stack' }, h('div', { className: 'behind t-peach' }), h('div', { className: 'behind t-blush' }), h('div', { className: 'front' }, photo(first.name), h('header', {}, h('b', {}, 'Highlights'), h('small', {}, shortDate(first.n.updated))),
    h('footer', {}, pics.length > 1 && chip('+' + (pics.length - 1), '', all), chip('Photos', 'images', all)))), 'Highlights', () => go({ note: first.n.id }));
}
const pictureCard = p => open(h('article', { className: 'card picture' }, photo(p.name), h('header', {}, h('b', {}, titleOf(p.n)), h('small', {}, shortDate(p.n.updated)))), titleOf(p.n), () => go({ note: p.n.id }));

// ---- menus -----------------------------------------------------------------------------------------
export function noteMenu(id, at) {
  const n = note(id), lock = locked(n), voice = n.kind === 'Voice';
  menu(at, [
    voice && !lock && ['Rename', 'pencil', () => nameVoice(id)],
    voice && !lock && ['Save to Downloads', 'file-down', () => exportVoice(n)],
    [n.pinned ? 'Unpin' : 'Pin to the top', 'pin', () => patch(id, { pinned: !note(id).pinned })],
    n.kind === 'Text' && ['Card color', 'palette', () => pickNoteTint(id)],
    ['Move to folder', 'folder-open', () => pickFolder(id, at)], ...extras(id),
    !voice && ['Open', 'external-link', () => go({ note: id })],
    !lock && n.images?.length > 0 && ['Edit picture', 'sliders-horizontal', () => go({ note: id, photo: n.images[0] })],
    ['Delete', 'trash-2', () => dropNote(id), { danger: true }],
  ]);
}
export async function exportVoice(n) { try { saveAs(await url(n.audio), `${titleOf(n)}.${n.audio.split('.').pop()}`); } catch (e) { toast(whyNot(e)); } }
export const nameVoice = id => askText({ title: 'Name this voice note', name: 'mic', tint: candy.Grape, value: note(id).title, hint: 'Name', empty: true, go: v => patch(id, { title: v }) });
export function dropNote(id) {
  const n = note(id);
  if (!n) return;
  if (nav.note === id) back();
  toast(`“${faceOf(n)}” moved to the recycle bin`, 'Undo', removeNote(id));
}
export function pickFolder(id, at) {
  const here = note(id).folder, put = f => { move(id, f.id); toast(`Moved to ${f.name}`); };
  menu(at, [...S.lib.folders.map(f => [f.name, '', () => put(f), { glyph: glyph(f, 24), ticked: f.id === here }]), ['New folder…', 'folder-plus', () => nameFolder(null, put)], here && ['Take out of folder', 'file-output', () => move(id, '')]]);
}
export function nameFolder(f, then) {
  askText({ title: f ? 'Rename' : 'New folder', name: f ? 'pencil' : 'folder-plus', tint: f ? candy.Grape : candy.Lime, value: f?.name, hint: 'Folder name', yes: f ? 'Done' : 'Create', go: v => {
    if (f) return changeFolder(f.id, { name: v });
    const made = addFolder(v);
    if (then) then(made); else go({ page: 'desk', folder: made.id });
  } });
}
export function folderMenu(id, at) {
  const f = folderOf(id), inside = nav.folder === id, make = kind => () => newNote(kind, { folder: id });
  menu(at, [
    ...(inside ? [['New note', 'square-pen', make('Text')], ['To-do list', 'list-checks', make('List')], ['Mind map', 'list-tree', make('Map')]] : [['Open', 'folder-open', () => go({ folder: id })]]),
    ['Rename', 'pencil', () => nameFolder(f)], ['Change icon', 'palette', () => folderIcon(f)],
    ['Delete folder', 'trash-2', () => dialog({ title: 'Delete this folder?', name: 'folder', danger: true, body: `What’s in ${f.name} goes back to the desk. Nothing in it is deleted.`, yes: 'Delete', go: () => { if (nav.folder === id) back(); removeFolder(id); } }), { danger: true }],
  ]);
}
function folderIcon(f) {
  const d = sheet('Folder icon', f.name, [
    h('div', { className: 'emoji' }, ICONS.map(i => h('button', { ariaLabel: 'Icon ' + i, ariaPressed: String(f.icon === i), onclick: () => { changeFolder(f.id, { icon: i }); d.close(); } }, i))),
    h('button', { className: 'row', onclick: async () => {
      const [file] = await pickFiles('image/*');
      if (!file) return;
      try { changeFolder(f.id, { icon: keepMedia((await shrink(file, 640)).blob, 'jpg') }); d.close(); } catch { toast(`“${file.name}” can’t be opened as a photo. Try a JPG or PNG.`); }
    } }, h('i', { style: `--c:${candy.Tangerine}` }, icon('image-plus', 19)), h('span', {}, 'Choose a picture'))]);
}

// ---- holding and dragging a card -------------------------------------------------------------------
/** Right-click or hold for its menu; drag (with the mouse, or after a hold) to put it somewhere else. */
function hold(e, show) {
  e.addEventListener('contextmenu', x => { x.preventDefault(); if (show && !menuOpen() && x.pointerType !== 'touch' && !dragged) show({ x: x.clientX, y: x.clientY }); });
  e.addEventListener('keydown', x => { if (show && (x.key === 'ContextMenu' || (x.shiftKey && x.key === 'F10'))) { x.preventDefault(); show(e); } });
  e.addEventListener('pointerdown', p => {
    if (p.button) return;
    const touch = p.pointerType !== 'mouse', x0 = p.clientX, y0 = p.clientY, box = e.parentElement?.closest('.cards');
    let armed = !touch, ghost = null, timer = touch ? setTimeout(() => { armed = true; e.classList.add('held'); navigator.vibrate?.(12); }, 420) : 0, keys = [];
    dragged = false;
    const still = t => { if (armed && touch) t.preventDefault(); };
    const moved = m => {
      const dx = m.clientX - x0, dy = m.clientY - y0;
      if (!ghost) {
        if (Math.hypot(dx, dy) < 8) return;
        if (!armed || !box || find) return stop();
        dragged = true;
        const r = e.getBoundingClientRect();
        ghost = e.cloneNode(true);
        // a canvas's picture doesn't come with its copy
        ghost.querySelectorAll('canvas').forEach((c, i) => c.getContext('2d').drawImage(e.querySelectorAll('canvas')[i], 0, 0));
        ghost.className += ' ghost'; ghost.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
        document.body.append(ghost); e.classList.add('lifted'); document.body.classList.add('dragging');
        keys = cards.map(c => c.dataset.key);
      }
      ghost.style.translate = `${dx}px ${dy}px`;
      const over = document.elementsFromPoint(m.clientX, m.clientY).map(x => x.closest?.('.card')).find(x => x && x !== e && x !== ghost && box.contains(x));
      if (over && !over.dataset.moving) {
        const from = keys.indexOf(e.dataset.key), to = keys.indexOf(over.dataset.key);
        keys.splice(to, 0, ...keys.splice(from, 1)); shuffle(keys);
      }
      const s = $('#screen'), edge = 70;
      if (m.clientY < edge) s.scrollTop -= 10; else if (m.clientY > innerHeight - edge) s.scrollTop += 10;
    };
    const stop = () => {
      clearTimeout(timer); e.classList.remove('held', 'lifted'); document.body.classList.remove('dragging');
      removeEventListener('pointermove', moved); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); removeEventListener('touchmove', still);
      if (ghost) { ghost.remove(); ghost = null; setPref({ order: { ...prefs.order, [orderKey()]: keys } }); }
      setTimeout(() => { dragged = false; });
    };
    const up = () => { const ask = touch && armed && !ghost && show; if (ask) dragged = true; stop(); if (ask) show(e); };
    addEventListener('pointermove', moved); addEventListener('pointerup', up); addEventListener('pointercancel', stop); addEventListener('touchmove', still, { passive: false });
  });
}
let cards = [];
/** How many columns [page] gets for [wanted]: two on a phone; on more room the middle of the screen first, then out to its edges. */
export function spread(page, wanted, most = 8) {
  if (innerWidth < 600) { page.style.removeProperty('--span'); return 2; }
  const side = getComputedStyle(page), room = page.clientWidth - parseFloat(side.paddingLeft) - parseFloat(side.paddingRight), wide = innerWidth > 2200 ? 350 : innerWidth < 1000 ? 250 : 300, fit = Math.max(2, Math.floor((room + 14) / (wide + 14))), n = Math.max(2, Math.min(fit, wanted, most));
  page.style.setProperty('--span', `${n === fit && n < most ? room : n * (wide + 14) - 14}px`);
  return n;
}
/** Cards into columns, each going where there is most room, as the phone lays them. */
function layCards() {
  const box = $('#cards');
  if (!box || !cards.length) return;
  const n = spread(box.closest('.page'), Math.max(Math.min(cards.length, 3), Math.ceil(cards.length / 2))), cols = Array.from({ length: n }, () => h('div', { className: 'col' }));
  box.replaceChildren(...cols);
  const tall = cols.map(() => 0);
  for (const c of cards) { const i = tall.indexOf(Math.min(...tall)); cols[i].append(c); tall[i] += c.offsetHeight + 12; }
}
function shuffle(keys) {
  const was = new Map(cards.map(c => [c, c.getBoundingClientRect()]));
  cards.sort((a, b) => keys.indexOf(a.dataset.key) - keys.indexOf(b.dataset.key)); layCards();
  for (const c of cards) {
    const a = was.get(c), b = c.getBoundingClientRect();
    if (a.left === b.left && a.top === b.top) continue;
    c.dataset.moving = '1';
    c.animate([{ translate: `${a.left - b.left}px ${a.top - b.top}px` }, { translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.32,.72,0,1)' }).finished.finally(() => { delete c.dataset.moving; });
  }
}
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; layCards(); } });

// ---- the screen ------------------------------------------------------------------------------------
export const dots = () => h('span', { className: 'dots' }, h('i'), h('i'), h('i'), h('i'));
const syncLabel = () => (S.demo ? 'Sign in to sync' : S.status === 'saving' || S.status === 'loading' ? 'Syncing…' : S.status === 'failed' || S.status === 'offline' ? 'Retry sync' : 'Sync now');
function syncNow() { if (S.demo) return signIn(); if (S.status === 'saved' && S.drive) toast('Checking Google Drive…'); mend(); }
const places = () => [
  ['Today', 'sun', () => go({ page: 'today' })], ['Habits', 'circle-dot', () => go({ page: 'habits' })], ['Thought of the day', 'sparkles', () => go({ page: 'thoughts' })],
  ['Files', 'files', () => go({ page: 'files' })], ['Tools', 'wrench', () => go({ page: 'tools' })], ['Import audio', 'audio-lines', bringSound], ['Reminders', 'bell', () => go({ page: 'desk', folder: '', shelf: 'Reminders' })], ['Archive', 'archive', () => go({ page: 'desk', folder: '', shelf: 'Archive' })], ['Recycle bin', 'trash-2', () => go({ page: 'bin' })], [syncLabel(), 'cloud', syncNow], ['Settings', 'settings', () => go({ settings: true })],
];
async function bringSound() { for (const f of await pickFiles('audio/*', true)) await importSound(f, nav.folder); }
export function openSearch() {
  if (nav.page !== 'desk' || $('#find')) return $('#find input')?.focus();
  const i = h('input', { type: 'search', value: find, placeholder: 'Search notes, files and inside PDFs', ariaLabel: 'Search notes and files', oninput: e => { find = e.target.value; lookInside(find, pdfs); drawCards(); sayLook(); }, onkeydown: e => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } } });
  const shut = () => { find = ''; lookInside('', pdfs); $('#find').remove(); $('.desktop .lookline')?.remove(); drawCards(); };
  $('.desktop .title').after(h('div', { id: 'find', className: 'glass' }, icon('search', 18), i, h('button', { ariaLabel: 'Close search', onclick: shut }, icon('x', 18))), h('p', { className: 'lookline', role: 'status' }));
  i.focus();
}
const sayLook = () => { const p = $('.desktop .lookline'); if (p) p.textContent = progress(); };
// cards are laid again only when another PDF turns out to have the words
addEventListener('inside', () => {
  if (!find || nav.page !== 'desk') return;
  sayLook();
  if (items().map(x => x.key).join() !== cards.map(c => c.dataset.key).join() || !cards.length) drawCards();
});
/** Builds the desk, or a folder's page. */
export function deskScreen() {
  const f = nav.folder && folderOf(nav.folder), shelf = nav.shelf;
  if (find) lookInside('', pdfs);
  find = '';
  const searchBtn = circle('search', 'Search', openSearch, 44, 19);
  const more = circle(f ? 'ellipsis' : dots(), 'More options', () => menuNow(), 44, 20);
  const menuNow = () => (f ? folderMenu(f.id, more) : menu(more, places()));
  const chipNav = !f && h('nav', { id: 'chips', className: 'chips', ariaLabel: 'Shelves' }, chips());
  const screen = h('div', { className: 'page desktop' },
    h('header', { className: 'top' }, f ? circle('chevron-left', 'Back', back, 44, 22) : h('span', { className: 'mark', role: 'img', ariaLabel: 'Dingo' }), lens(h('button', { id: 'state', className: 'glass', hidden: true, onclick: () => (S.demo ? signIn() : mend()) })), searchBtn, more),
    h('h1', { className: `title ${f || !SHELVES[shelf] ? 'all' : shelf.toLowerCase()}`, id: 'deskname' }, f ? f.name : headOf(shelf)),
    chipNav,
    !f && !S.demo && !installed && canInstall() && !sessionStorage.getItem('dingo.tabhint') && tabHint(),
    h('div', { id: 'cards', className: 'cards' }));
  return screen;
}
function tabHint() {
  const bar = h('div', { className: 'tabhint glass', role: 'note' },
    icon('smartphone', 17),
    h('span', {}, 'In a browser tab, Dingo needs a connection to save. Install it for full offline access.'),
    h('button', { className: 'tabhint-go', onclick: install }, 'Install'),
    h('button', { className: 'tabhint-x', ariaLabel: 'Dismiss offline hint', onclick: () => { try { sessionStorage.setItem('dingo.tabhint', '1'); } catch {} bar.remove(); } }, icon('x', 16)));
  return bar;
}
const chipsNow = () => [nav.shelf, ...prefs.shelvesOff, ...allLabels()].join('\n');
/** The shelves, with the labels in use right after the first so a phone shows them too. */
function chips() {
  const shelf = nav.shelf, one = (k, label, sign) => lens(h('button', { className: 'chip glass' + (sign ? ' labelchip' : '') + (k === shelf ? ' on' : ''), ariaCurrent: k === shelf ? 'page' : null, onclick: () => { if (k !== nav.shelf) swap({ shelf: k }); else if (sign) swap({ shelf: 'All' }); } }, sign && icon(sign, 15), label));
  const mine = shelvesInOrder().filter(k => !prefs.shelvesOff.includes(k)).map(k => one(k, SHELVES[k][0]));
  const special = [...new Set([...['Archive', 'Reminders'].filter(k => k === shelf), ...allLabels().map(l => 'label:' + l), ...(shelf.startsWith('label:') ? [shelf] : [])])].map(k => one(k, headOf(k), k === 'Archive' ? 'archive' : k === 'Reminders' ? 'bell' : 'tag'));
  mine.splice(1, 0, ...special); drawnChips = chipsNow();
  return mine;
}
let drawnChips = '';
export function drawCards(rise) {
  const box = $('#cards');
  if (!box) return;
  if ($('#chips') && drawnChips !== chipsNow()) $('#chips').replaceChildren(...chips());
  if (nav.folder && !folderOf(nav.folder)) return back();
  if (nav.folder) $('#deskname').textContent = folderOf(nav.folder).name;
  const list = inOrder(items()), focus = document.activeElement?.closest?.('.card')?.dataset.key;
  cards = list.map(card);
  if (rise) cards.forEach((c, i) => { c.classList.add('rise'); c.style.animationDelay = Math.min(i, 12) * 35 + 'ms'; c.addEventListener('animationend', () => c.classList.remove('rise'), { once: true }); });
  if (cards.length) layCards(); else box.replaceChildren(nothing());
  if (focus) cards.find(c => c.dataset.key === focus)?.focus({ preventScroll: true });
}
function nothing() {
  if (S.status === 'loading') return h('div', { className: 'empty' }, h('p', {}, STATUS.loading));
  if (find && /^Looking/.test(progress())) return h('div', { className: 'empty' }, h('h2', {}, 'Looking…'), h('p', {}, 'Going through the words in your PDFs.'));
  if (find) return h('div', { className: 'empty' }, h('h2', {}, 'Nothing found'), h('p', {}, `Nothing here has “${find}” in it.`));
  const [title, body, shape, label, act] = nav.folder ? ['Nothing in here yet', 'Hold or right-click a note or file and choose Move to folder.', 'square', 'New note', () => newNote('Text')] : EMPTY[nav.shelf] || NOLABEL;
  return h('div', { className: 'empty' }, mascot(shape, 'asleep'), h('h2', {}, title), h('p', {}, body), pill(label, act, { tint: candy.Sky }));
}
/** A word at the top only when something needs doing (or in Demo mode); manual sync lives in the 4-dot menu. */
export function drawState() {
  const b = $('#state'), warn = S.demo || ['failed', 'signin', 'newer', 'offline'].includes(S.status);
  if (b) {
    b.hidden = !warn;
    b.classList.toggle('demo', !!S.demo);
    b.textContent = S.demo ? 'Demo · Sign in to save' : STATUS[S.status];
  }
}

// ---- the dock --------------------------------------------------------------------------------------
let fan = false;
export const CREATE = () => [
  ['New note', 'square-pen', candy.Sky, () => newNote('Text')], ['To-do list', 'list-checks', candy.Mint, () => newNote('List')], ['New habit', 'circle-dot', '#4cd964', () => import('./habits.js').then(m => { m.askNewHabit(); go({ page: 'habits' }); })], ['Mind map', 'list-tree', candy.Grape, () => newNote('Map')],
  ['Photo note', 'camera', candy.Bubblegum, photoNote], ['New folder', 'folder-plus', candy.Lime, () => nameFolder()],
  ['New scan', 'file-scan', candy.Tomato, () => go({ tool: { name: 'scan' } })], ['QR scanner', 'qr-code', candy.Sky, () => go({ tool: { name: 'qr' } })], ['Open file', 'folder-open', candy.Grape, openFile], ['Combine PDFs', 'combine', candy.Mint, () => go({ tool: { name: 'combine', ids: [] } })], ['Photos to PDF', 'images', candy.Tangerine, () => import('./tools.js').then(m => m.photosToPdf())],
];
async function photoNote() { const files = await pickFiles('image/*', true); if (files.length) { const n = add('Text', { folder: nav.page === 'desk' ? nav.folder : '' }); await addPhotos(n.id, files); go({ note: n.id }); } }
export async function addPhotos(id, files) {
  for (const f of files) {
    try { const { blob } = await shrink(f), name = keepMedia(blob, 'jpg'); if (!note(id)) return; patch(id, { images: [...(note(id).images || []), name] }); }
    catch { toast(`“${f.name}” can’t be opened as a photo. Try a JPG or PNG.`); }
  }
}
export function setFan(on) { if (fan !== on) { fan = on; drawDock(); if (on) $('.fan button')?.focus({ preventScroll: true }); } }
export const fanOpen = () => fan;
export function drawDock() {
  const box = $('#dock'), rec = recording(), here = !nav.note && !nav.settings && !nav.file && !nav.tool && ['desk', 'files'].includes(nav.page) && !!S.account;
  box.hidden = !here && !rec;
  if (!here) fan = false;
  if (rec) {
    const bars = Array.from({ length: 22 }, () => h('i')), time = h('time', {}, '0:00');
    const beat = () => { const v = rec.levels.slice(-22); time.textContent = clock(Date.now() - rec.since); bars.forEach((b, i) => { b.style.height = 4 + 30 * (v[v.length - 22 + i] || 0) + 'px'; }); };
    const bar = h('div', { className: 'dock glass' }, h('button', { className: 'sub', ariaLabel: 'Cancel recording', title: 'Cancel', onclick: () => rec.cancel() }, icon('x', 22)), h('b', { className: 'live' }), time, h('div', { className: 'livewave', ariaHidden: 'true' }, bars),
      h('button', { className: 'stop', ariaLabel: 'Stop recording', title: 'Stop', onclick: () => rec.stop() }, h('i')));
    const tickOn = () => { if (!bar.isConnected) return removeEventListener('voicebeat', tickOn); beat(); };
    addEventListener('voicebeat', tickOn);
    return box.replaceChildren(lens(bar));
  }
  const side = SHORTCUTS[prefs.shortcut] || SHORTCUTS.Voice;
  const acts = CREATE().filter(a => !prefs.createOff.includes(a[0])), shut = () => setFan(false);
  if (box.querySelector('.plus') && !fan) { const old = box.querySelector('.fan'); if (old) { old.classList.add('out'); } }
  const plus = box.querySelector('.plus') || h('button', { className: 'plus', ariaLabel: 'Create', onclick: () => setFan(!fan) }, icon('plus', 28));
  plus.ariaExpanded = String(fan);
  if (!plus.isConnected) box.replaceChildren(lens(h('div', { className: 'dock glass' }, plus, prefs.shortcut !== 'None' && h('button', { className: 'mic', ariaLabel: side[0], title: side[0], onclick: side[2] }, icon(side[1], 24)))));
  box.querySelectorAll('.fan,.scrim').forEach(x => { if (fan) x.remove(); else { x.classList.add('out'); setTimeout(() => x.remove(), 120); } });
  if (fan) box.prepend(h('div', { className: 'scrim', onclick: shut }), h('div', { className: 'fan' + (acts.length <= 5 ? ' few' : ''), role: 'menu' }, acts.map(([label, name, colour, act]) =>
    h('button', { role: 'menuitem', onclick: () => { shut(); act(); } }, h('i', { style: `background:${colour}` }, icon(name, 24)), label))));
}
/** The dock afresh, when what it holds was changed in Settings. */
export function newDock() { const b = $('#dock'); if (!recording()) b.replaceChildren(); drawDock(); }
addEventListener('namevoice', e => { if (note(e.detail)) nameVoice(e.detail); });
