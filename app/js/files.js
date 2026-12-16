// The person's files: opening them, their cards on the desk, and the Files screen (ui/desk/FilesScreen.kt, ui/home/Cards.kt).
import { addFile, addFolder, blobOf, changeFile, fileOf, removeFile, S, url, whyNot } from './store.js';
import { askText, candy, circle, count, dialog, glyph, h, icon, menu, pickFiles, pill, saveBlob, sheet, toast } from './ui.js';
import { back, go, nav } from './nav.js';
import { lookInside, progress, within } from './inside.js';

export const OPENS = '.pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.md,.csv,application/pdf,image/*,text/plain';
const ext = f => (f.name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
export const kindOf = f => (ext(f) === 'pdf' ? 'pdf' : ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext(f)) ? 'image' : ['txt', 'md', 'csv'].includes(ext(f)) ? 'text' : 'other');
const KIND = { pdf: ['PDFs', 'file-text', '#FF5B4F'], image: ['Images', 'image', '#00A99D'], text: ['Text', 'type', '#0A84FF'], other: ['Other files', 'file', '#6F7690'] };
export const bare = f => f.name.replace(/\.[a-z0-9]+$/i, '');
const last = f => f.opened || f.created;
export const recent = () => [...S.lib.files].sort((a, b) => last(b) - last(a));
export const pdfs = () => recent().filter(f => kindOf(f) === 'pdf');
export const size = n => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`);
const daysAgo = t => Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
export function when(t) {
  const d = new Date(t), days = daysAgo(t);
  return Date.now() - t < 60_000 ? 'Just now' : days === 0 ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : days === 1 ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---- the first page of each file ---------------------------------------------------------------
const thumbs = new Map();
let queue = Promise.resolve();
function thumb(f) {
  if (!thumbs.has(f.media)) {
    const made = queue.then(async () => {
      if (kindOf(f) === 'image') return url(f.media);
      if (kindOf(f) !== 'pdf') throw new Error('no picture');
      const { drawPage, openPdf, toJpeg } = await import('./pdf.js');
      const doc = await openPdf(await blobOf(f.media));
      try { return URL.createObjectURL(await toJpeg(await drawPage(doc, 1, 320), 0.85)); } finally { doc.loadingTask.destroy(); }
    });
    queue = made.catch(() => {}); thumbs.set(f.media, made); made.catch(() => setTimeout(() => thumbs.delete(f.media), 20_000));
  }
  return thumbs.get(f.media);
}
const lines = () => [0, 1, 2, 3, 4].map(() => h('i'));
/** A sheet of paper showing the file's first page, with its kind on the corner. */
export function paper(f, badge = true) {
  const e = h('span', { className: 'paper' }, h('span', { className: 'lines' }, lines()), badge && h('b', { style: `background:color-mix(in oklab, ${KIND[kindOf(f)][2]} 70%, #000)` }, ext(f).slice(0, 4).toUpperCase() || 'FILE'));
  thumb(f).then(u => e.prepend(h('img', { src: u, alt: '', draggable: false })), () => {});
  return e;
}

// ---- cards on the desk -------------------------------------------------------------------------
/** "Files" and "Pdf": a big word and two sheets of paper. */
export const collection = (word, tone) => h('article', { className: `card folder collection t-${tone}` }, h('span', { className: 'sheets', ariaHidden: 'true' }, h('span', {}, lines()), h('span', {}, lines())), h('h3', {}, word));
export function recentCard(rows, chip) {
  const [label, name] = KIND[kindOf(rows[0])], all = () => go({ page: 'files', folder: '' });
  return h('article', { className: 'card stack recent' }, h('div', { className: 'behind t-blush' }), h('div', { className: 'front t-sky' }, h('header', {}, h('b', {}, 'Recent'), h('small', {}, when(last(rows[0])))),
    h('div', { className: 'spread' }, rows.slice(0, 3).map(f => paper(f)).reverse()), h('footer', {}, rows.length > 1 && chip('+' + (rows.length - 1), '', all), chip(label, name, all))));
}
/** The page the words are on, and what's around them there. */
const foundAt = w => h('small', { className: 'wordhit' }, h('b', {}, `Page ${w.page}: `), w.before, h('mark', {}, w.match), w.after);
export const docCard = (f, tone, w) => h('article', { className: `card doc t-${tone}` }, h('div', {}, paper(f), f.starred && h('span', { className: 'starred' }, icon('star', 14))), h('h3', {}, bare(f)), w ? foundAt(w) : h('small', {}, when(last(f))));

// ---- doing things with a file -------------------------------------------------------------------
/** [words]: what was searched for, shown where it is. */
export const openIt = (f, words = '') => go({ file: f.id, find: words ? { id: f.id, words } : null });
/** Files from this device, kept in the person's Drive. Returns what was kept. */
export async function bring(accept = OPENS, many = true) {
  const kept = [];
  for (const x of await pickFiles(accept, many)) {
    if (x.size > 200e6) { toast(`“${x.name}” is over 200 MB, too big to keep.`); continue; }
    kept.push(addFile(x, x.name, { folder: nav.page === 'desk' ? nav.folder : '' }));
  }
  return kept;
}
export async function openFile() { const kept = await bring(); if (kept.length === 1) openIt(kept[0]); else if (kept.length) toast(`${count(kept.length, 'file', 'files')} added`); }
/** Keeps what a tool made, opens it, and offers it as a download. */
export function keep(blob, name) {
  const f = addFile(blob, name);
  go({ file: f.id, tool: null }); toast('Saved in Files', 'Download', () => saveBlob(blob, name));
  return f;
}
export async function download(f) { try { saveBlob(await blobOf(f.media), f.name); } catch (e) { toast(whyNot(e)); } }
export async function share(f) {
  try {
    const blob = await blobOf(f.media), file = new File([blob], f.name, { type: blob.type });
    if (!navigator.canShare?.({ files: [file] })) return download(f);
    await navigator.share({ files: [file], title: f.name });
  } catch (e) { if (e.name !== 'AbortError') toast('Couldn’t share this file. Download it instead.'); }
}
export function dropFile(id) { const f = fileOf(id); if (!f) return; if (nav.file === id) back(); toast(`“${f.name}” moved to the recycle bin`, 'Undo', removeFile(id)); }
export const nameFile = f => askText({ title: 'Rename', name: 'pencil', tint: candy.Grape, value: bare(f), hint: 'File name', max: 120, go: v => changeFile(f.id, { name: v.replace(/[\\/:*?"<>|]/g, ' ') + (ext(f) ? '.' + ext(f) : '') }) });
export function toFolder(f, at) {
  const put = to => { changeFile(f.id, { folder: to.id }); toast(`Moved to ${to.name}`); };
  menu(at, [...S.lib.folders.map(x => [x.name, '', () => put(x), { glyph: glyph(x, 24), ticked: x.id === f.folder }]),
    ['New folder…', 'folder-plus', () => askText({ title: 'New folder', name: 'folder-plus', tint: candy.Lime, hint: 'Folder name', yes: 'Create', go: v => put(addFolder(v)) })], f.folder && ['Take out of folder', 'file-output', () => changeFile(f.id, { folder: '' })]]);
}
export function fileMenu(id, at, more = []) {
  const f = fileOf(id);
  if (!f) return;
  menu(at, [nav.file !== id && ['Open', 'external-link', () => openIt(f)], ...more, [f.starred ? 'Remove star' : 'Star', 'star', () => changeFile(id, { starred: !fileOf(id).starred })], ['Rename', 'pencil', () => nameFile(f)], ['Move to folder', 'folder-open', () => toFolder(f, at)], kindOf(f) === 'pdf' && ['Make searchable', 'scan-text', () => import('./tools.js').then(t => t.searchable(f))],
    navigator.canShare && ['Share', 'share-2', () => share(f)], ['Download', 'file-down', () => download(f)], ['Delete', 'trash-2', () => dropFile(id), { danger: true }]]);
}
/** Asks for one PDF: from Files, or from this device. */
export function choosePdf(title, then) {
  const fromHere = async () => { const [f] = await bring('.pdf,application/pdf', false); if (f && kindOf(f) === 'pdf') { d.close(); then(f); } else if (f) toast('Choose a PDF.'); };
  const d = sheet(title, 'Choose a PDF', [h('button', { className: 'row', onclick: fromHere }, h('i', { style: `--c:${candy.Mint}` }, icon('folder-open', 19)), h('span', {}, 'From this device')),
    pdfs().map(f => h('button', { className: 'row', onclick: () => { d.close(); then(f); } }, paper(f, false), h('span', {}, bare(f), h('small', {}, `${when(last(f))}, ${size(f.size)}`))))]);
}

// ---- the Files screen --------------------------------------------------------------------------
const look = { tab: 0, kind: '', byName: false, flip: false, find: '' }, chosen = new Set();
const NONE = [['No recent files', 'Files you open will appear here.'], ['Nothing starred yet', 'Star a file to find it here.']];
const bucket = t => { const d = daysAgo(t); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : d < 7 ? 'This week' : 'Earlier'; };
export function filesScreen() {
  const body = h('div', {}), head = h('div', {}), root = h('div', { className: 'page desktop files' }, head, body);
  const rows = () => {
    const q = look.find.trim().toLowerCase();
    const r = recent().filter(f => (q ? f.name.toLowerCase().includes(q) || within(f, q) : !look.tab || f.starred) && (!look.kind || kindOf(f) === look.kind));
    if (look.byName) r.sort((a, b) => a.name.localeCompare(b.name));
    return look.flip ? r.reverse() : r;
  };
  const flip = id => { if (!chosen.delete(id)) chosen.add(id); draw(); };
  const row = f => { const w = look.find && kindOf(f) === 'pdf' && within(f, look.find); return h('div', { className: 'filerow' + (chosen.has(f.id) ? ' on' : ''), oncontextmenu: e => { e.preventDefault(); fileMenu(f.id, { x: e.clientX, y: e.clientY }); } },
    h('button', { className: 'pickfile', role: 'checkbox', ariaChecked: String(chosen.has(f.id)), ariaLabel: 'Select ' + f.name, onclick: () => flip(f.id) }, paper(f), h('i', {}, icon('check', 16))),
    h('button', { className: 'open', onclick: () => (chosen.size ? flip(f.id) : openIt(f, w ? look.find.trim() : '')) }, h('b', {}, bare(f)), w ? foundAt(w) : h('small', {}, `${when(last(f))}, ${size(f.size)}`)), f.starred && icon('star', 16),
    h('button', { className: 'more', ariaLabel: 'Options for ' + f.name, onclick: e => fileMenu(f.id, e.currentTarget) }, icon('ellipsis', 20))); };
  const list = () => {
    const r = rows();
    if (!r.length) {
      const [t, p] = look.find ? (/^Looking/.test(progress()) ? ['Looking…', 'Going through the words in your PDFs.'] : ['No results', 'Try another word.']) : look.kind ? [`No ${KIND[look.kind][0]} here`, 'Choose All files from the menu at the top.'] : NONE[look.tab];
      return [h('div', { className: 'empty' }, h('h2', {}, t), h('p', {}, p), !look.find && !look.kind && !look.tab && pill('Open file', openFile, { tint: candy.Tomato }))];
    }
    const groups = new Map(), one = look.byName || look.find;
    for (const f of r) { const k = one ? count(r.length, 'file', 'files') : bucket(last(f)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
    return [...groups].map(([k, l]) => h('section', {}, h('h2', {}, k, !one && h('small', {}, l.length)), h('div', { className: 'panel' }, l.map(row))));
  };
  const place = (name, colour, label, act) => h('button', { className: 'row', onclick: act }, h('i', { style: `--c:${colour}` }, icon(name, 19)), h('span', {}, label), icon('chevron-right', 18));
  const places = () => h('section', {}, h('h2', {}, 'Places'), h('div', { className: 'panel' }, place('smartphone', candy.Sky, 'On this device', openFile), place('images', candy.Tangerine, 'Photos to PDF', () => dispatchEvent(new CustomEvent('runtool', { detail: 'photos' }))), place('file-scan', candy.Tomato, 'New scan', () => go({ tool: { name: 'scan' } }))));
  const said = h('p', { className: 'lookline', role: 'status' });
  const drawBody = () => { said.textContent = look.find ? progress() : ''; body.replaceChildren(...(said.textContent ? [said] : []), ...list(), ...(look.find ? [] : [places()])); };
  const draw = () => {
    for (const id of chosen) if (!fileOf(id)) chosen.delete(id);
    const set = fields => () => { Object.assign(look, fields); draw(); };
    const more = circle('ellipsis', 'More options', () => menu(more, [['Open file', 'folder-open', openFile], ['Tools', 'wrench', () => go({ page: 'tools' })], ['Sort by date', 'clock', set({ byName: false }), { ticked: !look.byName }], ['Sort by name', 'a-arrow-down', set({ byName: true }), { ticked: look.byName }], ['Reverse order', 'arrow-up-down', set({ flip: !look.flip }), { ticked: look.flip }],
      ['All files', 'files', set({ kind: '' }), { ticked: !look.kind }], ...['pdf', 'image', 'text'].map(k => [KIND[k][0], KIND[k][1], set({ kind: k }), { ticked: look.kind === k }])]));
    const picked = [...chosen].map(fileOf), clear = () => { chosen.clear(); draw(); };
    const joinable = picked.length > 1 && picked.every(f => ['pdf', 'image'].includes(kindOf(f)));
    const bin = () => dialog({ title: `Delete ${count(picked.length, 'file', 'files')}?`, name: 'trash-2', danger: true, body: 'They go to the recycle bin for 30 days, on every device.', yes: 'Delete', go: () => { picked.forEach(f => removeFile(f.id)); clear(); } });
    head.replaceChildren(chosen.size ? h('header', { className: 'top picked' }, circle('x', 'Clear selection', clear), h('b', {}, `${chosen.size} selected`),
      joinable && circle('combine', 'Combine', () => { chosen.clear(); go({ tool: { name: 'combine', ids: picked.map(f => f.id) } }); }), circle('file-down', 'Download', () => { picked.forEach(download); clear(); }), circle('trash-2', 'Delete', bin))
      : h('header', { className: 'top' }, circle('chevron-left', 'Back', back, 40, 22), more),
    h('h1', { className: 'title pdfs' }, 'Files'), h('div', { className: 'glass seek' }, icon('search', 20), h('input', { type: 'search', placeholder: 'Search names and inside PDFs', ariaLabel: 'Search your files', value: look.find, oninput: e => { look.find = e.target.value; lookInside(look.find, pdfs); drawBody(); } })),
    h('div', { className: 'tabs glass' }, ['Recent', 'Starred'].map((t, i) => h('button', { ariaPressed: String(look.tab === i), onclick: set({ tab: i }) }, t))));
    drawBody();
  };
  look.find = ''; chosen.clear();
  const more1 = () => { if (look.find) drawBody(); };
  addEventListener('inside', more1); root.quit = () => { removeEventListener('inside', more1); lookInside('', pdfs); };
  root.refresh = () => { if (document.activeElement?.closest('.seek')) drawBody(); else draw(); };
  draw();
  return root;
}
