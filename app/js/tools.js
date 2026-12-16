// The Tools screen (ui/desk/ToolsScreen.kt) and what each tool does.
import { add, addFile, addFolder, blobOf, fileOf, keepMedia, whyNot } from './store.js';
import { bare, bring, choosePdf, keep, kindOf, openIt, paper, recent, size } from './files.js';
import { candy, circle, count, dialog, h, icon, menu, pickFiles, pill, prefs, sheet, shrink, toast } from './ui.js';
import { back, go, nav, swap } from './nav.js';
import { combine, drawPage, openPdf, pageText, rearrange, shrinkPdf, stamp, textToPdf, toJpeg, trim } from './pdf.js';
import { passwordFor } from './viewer.js';
import { spread } from './desk.js';
import { knownWords, learnWord } from './words.js';

const onPdf = (title, act) => () => choosePdf(title, act), screen = (name, title) => onPdf(title, f => go({ tool: { name, id: f.id } }));
// key, name, icon, what it does, tone, where it's listed, what it starts
const TOOLS = [
  ['sign', 'Fill & Sign', 'signature', 'Fill in forms and sign them', 'lavender', 'Edit', screen('sign', 'Fill & Sign')],
  ['qr', 'QR codes', 'qr-code', 'Scan a code or make your own', 'sky', 'Create Read', () => go({ tool: { name: 'qr' } })],
  ['scan', 'New scan', 'camera', 'Scan paper with the camera', 'peach', 'Create', () => go({ tool: { name: 'scan' } })],
  ['combine', 'Combine', 'combine', 'Join several files into one PDF', 'sky', 'Create Edit', () => go({ tool: { name: 'combine', ids: [] } })],
  ['organise', 'Organise', 'layout-grid', 'Reorder, rotate and delete pages', 'sage', 'Edit', screen('organise', 'Organise pages')],
  ['split', 'Split', 'scissors', 'Turn one PDF into several', 'butter', 'Edit', onPdf('Split', split)],
  ['ocr', 'Make searchable', 'scan-text', 'Read the words in a scan so you can search it', 'butter', 'Edit Read', onPdf('Make searchable', searchable)],
  ['read', 'Read aloud', 'headphones', 'Listen to a PDF', 'orchid', 'Read', onPdf('Read aloud', f => go({ file: f.id, read: true }))],
  ['compress', 'Compress', 'file-archive', 'Make a PDF smaller', 'peach', 'Convert', onPdf('Compress', compress)],
  ['photos', 'Photos to PDF', 'images', 'Turn your photos into one PDF', 'blush', 'Create Convert', photosToPdf],
  ['export', 'PDF to pictures', 'file-image', 'Save each page as a picture', 'lavender', 'Convert', onPdf('PDF to pictures', toPictures)],
  ['crop', 'Crop', 'crop', 'Trim the margins of every page', 'sky', 'Edit', screen('crop', 'Crop')],
  ['text', 'Text to PDF', 'type', 'Type or paste text and save it as a PDF', 'butter', 'Create Convert', writePdf],
  ['words', 'PDF to text', 'file-text', 'Save the words of a PDF as a plain text file', 'sage', 'Convert', onPdf('PDF to text', toWords)],
  ['photo', 'Edit photo', 'sliders-horizontal', 'Crop, straighten and adjust a picture', 'orchid', 'Edit', editPhoto],
];
export const runTool = key => TOOLS.find(t => t[0] === key)?.[6]();
addEventListener('runtool', e => runTool(e.detail));

// ---- the screen: tiles of uneven heights, as on the phone -----------------------------------------
const RHYTHM = [196, 144, 168, 144, 196, 144];
let shelf = 'All';
export function toolsScreen() {
  const bento = h('div', { className: 'bento' }), chips = h('nav', { className: 'chips', ariaLabel: 'Kinds of tools' });
  const draw = () => {
    if (!root.isConnected) return removeEventListener('resize', draw);
    const list = TOOLS.filter(t => shelf === 'All' || t[5].includes(shelf)), n = spread(root, Math.ceil(list.length / 2), 5), phase = Math.max(1, Math.floor(6 / n));
    const cols = Array.from({ length: n }, () => h('div', { className: 'col' }));
    list.forEach(([, name, pic, about, tone, , act], i) => {
      const tall = RHYTHM[(Math.floor(i / n) + (i % n) * phase) % 6];
      cols[i % n].append(h('button', { className: `card tile t-${tone} rise`, style: `height:${tall}px;animation-delay:${Math.min(i, 12) * 35}ms`, ariaLabel: `${name}. ${about}`, onclick: act }, icon(pic, 88), h('h3', {}, name), tall >= 160 && h('p', {}, about)));
    });
    bento.replaceChildren(...cols);
    chips.replaceChildren(...['All', 'Read', 'Create', 'Edit', 'Convert'].map(c => h('button', { className: 'chip glass' + (c === shelf ? ' on' : ''), ariaCurrent: c === shelf ? 'page' : null, onclick: () => { shelf = c; draw(); } }, c)));
  };
  const more = circle('ellipsis', 'More options', () => menu(more, [['Files', 'files', () => swap({ page: 'files' })], ['Open file', 'folder-open', async () => { const [f] = await bring(undefined, false); if (f) openIt(f); }], ['Settings', 'settings', () => go({ settings: true })]]));
  const root = h('div', { className: 'page desktop toolroom' }, h('header', { className: 'top' }, circle('chevron-left', 'Back', back, 40, 22), more), h('h1', { className: 'title pdfs' }, 'Tools'), chips, bento);
  root.refresh = () => {}; addEventListener('resize', draw); requestAnimationFrame(draw);
  return root;
}

// ---- tools that need no screen of their own -------------------------------------------------------
/** Runs [work] under a "please wait" card; [work] may say how far it is. Tells what went wrong. */
async function busy(title, work) {
  const line = h('p', {}, 'One moment…'), d = dialog({ title, name: 'wrench', body: line, no: null }), hold = e => e.preventDefault();
  d.addEventListener('cancel', hold);
  try { return await work(text => { line.textContent = text; }); } catch (e) {
    toast(e.message === 'locked' ? 'This PDF is locked with a password, so it can’t be changed here.' : ['missing', 'offline'].includes(e.message) ? whyNot(e) : 'This didn’t work. The file may be damaged.');
    console.warn(title, e.message);
  } finally { d.close(); }
}
/** Photos as JPEGs a PDF can hold. */
async function photos(files) {
  const out = [];
  for (const f of files) { try { out.push((await shrink(f, 2400)).blob); } catch { toast(`“${f.name}” can’t be opened as a photo. Try a JPG or PNG.`); } }
  return out;
}
export const today = () => new Date().toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
export async function photosToPdf() {
  const files = await pickFiles('image/*', true);
  if (files.length) await busy('Photos to PDF', async () => { const pics = await photos(files); if (pics.length) keep(await combine(pics), `Photos ${today()}.pdf`); });
}
async function editPhoto() {
  const [f] = await pickFiles('image/*');
  if (!f) return;
  try { const pic = keepMedia((await shrink(f)).blob, 'jpg'), n = add('Text', { title: bare(f), images: [pic] }); go({ note: n.id, photo: pic }); } catch { toast(`“${f.name}” can’t be opened as a photo. Try a JPG or PNG.`); }
}
function writePdf() {
  const name = h('input', { placeholder: 'Title', ariaLabel: 'Title', maxLength: 120 }), text = h('textarea', { placeholder: 'Type or paste your text', ariaLabel: 'Text', rows: 10 });
  dialog({ title: 'Text to PDF', name: 'type', tint: candy.Sky, body: h('div', {}, h('div', { className: 'field' }, name), h('div', { className: 'field' }, text)), yes: 'Make PDF', go: () => {
    if (!text.value.trim() && !name.value.trim()) { text.focus(); return false; }
    busy('Text to PDF', async () => keep(await textToPdf(name.value.trim(), text.value), `${name.value.trim().replace(/[\\/:*?"<>|]/g, ' ') || 'Text ' + today()}.pdf`));
  } }).classList.add('roomy');
}
const readPdf = async f => openPdf(await blobOf(f.media), passwordFor(f));
function toWords(f) {
  busy('PDF to text', async say => {
    const doc = await readPdf(f), out = [];
    for (let n = 1; n <= doc.numPages; n++) { say(`Page ${n} of ${doc.numPages}`); out.push(await pageText(doc, n)); }
    doc.loadingTask.destroy();
    if (!out.some(Boolean)) return toast('There are no words in this PDF. Its pages are pictures.');
    keep(new Blob([out.join('\n\n')], { type: 'text/plain' }), bare(f) + '.txt');
  });
}
function toPictures(f) {
  busy('PDF to pictures', async say => {
    const doc = await readPdf(f), many = doc.numPages > 1, folder = many ? addFolder(bare(f), '🖼️').id : '';
    let one;
    for (let n = 1; n <= doc.numPages; n++) { say(`Page ${n} of ${doc.numPages}`); one = addFile(await toJpeg(await drawPage(doc, n, 1800)), `${bare(f)}${many ? ' ' + n : ''}.jpg`, { folder }); }
    const pages = doc.numPages;
    doc.loadingTask.destroy();
    if (many) { go({ page: 'desk', folder }); toast(`${count(pages, 'picture', 'pictures')} saved in a new folder`); } else openIt(one);
  });
}
export function searchable(f) {
  busy('Make searchable', async say => {
    say('Getting ready. The first time, about 7 MB is downloaded.');
    const { readFile } = await import('./ocr.js'), many = await readFile(f.id, (n, all) => say(`Reading page ${n} of ${all}`), passwordFor(f));
    toast(many ? `${count(many, 'word', 'words')} read. You can search this PDF now.` : 'There were no new words to read in this PDF.');
  });
}
/** A new scan is read by itself, while the person goes on. Not on a connection set to save data. */
export function readNew(f) {
  if (!prefs.readScans || navigator.connection?.saveData) return;
  import('./ocr.js').then(({ readFile }) => readFile(f.id)).then(many => { if (many) toast('The words in your scan can be searched now'); }).catch(e => console.warn('Scan:', e.message));
}
function compress(f) {
  const go = async (side, quality) => {
    d.close();
    await busy('Compress', async say => {
      const made = await shrinkPdf(await blobOf(f.media), side, quality, (n, all) => say(`Page ${n} of ${all}`));
      if (made.size >= f.size * 0.95) return toast('This PDF is already as small as it gets here.');
      keep(made, bare(f) + ' (smaller).pdf'); toast(`From ${size(f.size)} to ${size(made.size)}`);
    });
  };
  const row = (label, sub, colour, ...how) => h('button', { className: 'row', onclick: () => go(...how) }, h('i', { style: `--c:${colour}` }, icon('file-archive', 19)), h('span', {}, label, h('small', {}, sub)));
  const d = sheet('Compress', `${bare(f)}, ${size(f.size)}. Pages become pictures, so their words can’t be selected afterwards. The original stays.`, [row('Best quality', 'Good for printing', candy.Mint, 2200, 0.82), row('Medium', 'Good for email', candy.Sky, 1600, 0.7), row('Smallest', 'Good for a slow connection', candy.Tomato, 1100, 0.55)]);
}
/** "1-3, 5" as lists of pages; null when it makes no sense. */
export function ranges(text, total) {
  if (!text.trim()) return Array.from({ length: total }, (_, i) => [i]);
  const out = [];
  for (const part of text.split(',').map(x => x.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*(?:[-–]\s*(\d+))?$/), a = +m?.[1], b = +(m?.[2] || a);
    if (!m || a < 1 || b < a || b > total) return null;
    out.push(Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
  }
  return out.length ? out : null;
}
async function split(f) {
  let total = 0;
  await busy('Split', async () => { const doc = await readPdf(f); total = doc.numPages; doc.loadingTask.destroy(); });
  if (!total) return;
  if (total === 1) return toast('This PDF has only one page.');
  const box = h('input', { placeholder: 'For example 1-3, 4-6', ariaLabel: 'Pages for each new PDF' });
  dialog({ title: 'Split', name: 'scissors', tint: candy.Tangerine, body: h('div', {}, h('p', {}, `${bare(f)} has ${total} pages. Say which pages go in each new PDF, or leave it empty to make one PDF per page.`), h('div', { className: 'field' }, box)), yes: 'Split', go: () => {
    const sets = ranges(box.value, total);
    if (!sets) { toast(`Use page numbers from 1 to ${total}, like 1-3, 4-6.`); box.focus(); return false; }
    busy('Split', async say => {
      const blob = await blobOf(f.media), made = [];
      for (const pages of sets) { say(`PDF ${made.length + 1} of ${sets.length}`); made.push([await rearrange(blob, pages.map(n => ({ n }))), `${bare(f)} ${pages.length > 1 ? `${pages[0] + 1}-${pages.at(-1) + 1}` : pages[0] + 1}.pdf`]); }
      if (made.length === 1) return keep(...made[0]);
      const folder = addFolder(bare(f), '📚').id;
      made.forEach(([b, n]) => addFile(b, n, { folder }));
      go({ page: 'desk', folder }); toast(`${made.length} PDFs saved in a new folder`);
    });
  } });
}

// ---- tools with a screen --------------------------------------------------------------------------
export const room = (title, ...kids) => h('div', { className: 'page workroom' }, h('header', { className: 'top' }, circle('chevron-left', 'Back', back, 40, 22), h('b', {}, title), ...kids));

export function combineScreen() {
  let list = (nav.tool.ids || []).map(fileOf).filter(Boolean);
  const name = h('input', { value: `Combined ${today()}`, ariaLabel: 'Name the combined file', maxLength: 120 }), box = h('div', { className: 'panel' });
  const join = pill('Combine as PDF', () => busy('Combine', async say => {
    const blobs = [];
    for (const f of list) { say(f.name); const b = await blobOf(f.media); blobs.push(kindOf(f) === 'image' && !['image/jpeg', 'image/png'].includes(b.type) ? (await shrink(b, 2400)).blob : b); }
    keep(await combine(blobs), (name.value.trim().replace(/[\\/:*?"<>|]/g, ' ') || 'Combined') + '.pdf');
  }), { tint: candy.Sky });
  const shift = (i, by) => { list.splice(i + by, 0, ...list.splice(i, 1)); draw(); };
  const draw = () => {
    box.replaceChildren(...list.map((f, i) => h('div', { className: 'filerow' }, paper(f), h('span', { className: 'open' }, h('b', {}, bare(f)), h('small', {}, size(f.size))),
      h('button', { className: 'more', ariaLabel: 'Move up ' + f.name, disabled: !i, onclick: () => shift(i, -1) }, icon('chevron-up', 20)), h('button', { className: 'more', ariaLabel: 'Move down ' + f.name, disabled: i === list.length - 1, onclick: () => shift(i, 1) }, icon('chevron-down', 20)),
      h('button', { className: 'more', ariaLabel: 'Take out ' + f.name, onclick: () => { list.splice(i, 1); draw(); } }, icon('x', 20)))),
    h('button', { className: 'row', onclick: choose }, h('i', { style: `--c:${candy.Mint}` }, icon('file-plus', 19)), h('span', {}, 'Add from Files')), h('button', { className: 'row', onclick: async () => { list.push(...(await bring('.pdf,image/*')).filter(f => ['pdf', 'image'].includes(kindOf(f)))); draw(); } }, h('i', { style: `--c:${candy.Tangerine}` }, icon('folder-open', 19)), h('span', {}, 'Add from this device')));
    join.disabled = list.length < 2;
  };
  const choose = () => {
    const left = recent().filter(f => ['pdf', 'image'].includes(kindOf(f)) && !list.includes(f));
    if (!left.length) return toast('No more PDFs or pictures in Files. Add some from this device.');
    const d = sheet('Add from Files', 'Tap each file to add it', left.map(f => h('button', { className: 'row', onclick: e => { list.push(f); e.currentTarget.remove(); draw(); if (!d.querySelector('.row')) d.close(); } }, paper(f), h('span', {}, bare(f), h('small', {}, size(f.size))))));
  };
  draw();
  const root = room('Combine');
  root.append(h('div', { className: 'work' }, h('p', { className: 'tell' }, 'Put the files in the order you want. PDFs and pictures both work.'), box, h('div', { className: 'field' }, name), join));
  return root;
}

export function organiseScreen(id) {
  const f = fileOf(id), grid = h('div', { className: 'pagegrid' }), done = pill('Save', save, { tint: candy.Sky }), root = room('Organise pages', done);
  let pages = [], doc = null, gone = false; const pics = new Map(), was = [];
  const note = () => JSON.stringify(pages);
  const act = fn => () => { was.push(note()); fn(); draw(); };
  const undo = circle('undo-2', 'Undo', () => { if (was.length) { pages = JSON.parse(was.pop()); draw(); } }); done.before(undo);
  const draw = () => {
    undo.disabled = !was.length; done.disabled = !was.length || !pages.length;
    grid.replaceChildren(...pages.map((p, i) => h('figure', { draggable: true, data: { i }, ondragstart: e => { e.dataTransfer.setData('text/plain', i); e.dataTransfer.effectAllowed = 'move'; }, ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); const from = +e.dataTransfer.getData('text/plain'); if (from !== i && pages[from]) act(() => pages.splice(i, 0, ...pages.splice(from, 1)))(); } },
      h('div', {}, h('img', { alt: `Page ${p.n + 1}`, draggable: false, src: pics.get(p.n) || '', style: `rotate:${p.turn}deg` })), h('figcaption', {}, String(i + 1)),
      h('div', { className: 'acts' }, h('button', { ariaLabel: `Move page ${i + 1} earlier`, disabled: !i, onclick: act(() => pages.splice(i - 1, 0, ...pages.splice(i, 1))) }, icon('chevron-left', 18)), h('button', { ariaLabel: `Rotate page ${i + 1}`, onclick: act(() => { p.turn = (p.turn + 90) % 360; }) }, icon('rotate-cw', 17)),
        h('button', { ariaLabel: `Delete page ${i + 1}`, disabled: pages.length === 1, onclick: act(() => pages.splice(i, 1)) }, icon('trash-2', 17)), h('button', { ariaLabel: `Move page ${i + 1} later`, disabled: i === pages.length - 1, onclick: act(() => pages.splice(i + 1, 0, ...pages.splice(i, 1))) }, icon('chevron-right', 18))))));
  };
  function save() { busy('Organise pages', async () => keep(await rearrange(await blobOf(f.media), pages), bare(f) + ' (organised).pdf')); }
  (async () => {
    doc = await readPdf(f); pages = Array.from({ length: doc.numPages }, (_, n) => ({ n, turn: 0 })); draw();
    for (let n = 0; n < doc.numPages && !gone; n++) { pics.set(n, URL.createObjectURL(await toJpeg(await drawPage(doc, n + 1, 300), 0.8))); grid.querySelectorAll('img').forEach(i => { if (i.alt === `Page ${n + 1}`) i.src = pics.get(n); }); }
  })().catch(() => { if (!gone) grid.replaceChildren(h('p', { className: 'tell' }, 'This PDF won’t open. It may be damaged or locked.')); });
  root.append(h('div', { className: 'work wide' }, grid)); root.quit = () => { gone = true; doc?.loadingTask.destroy(); };
  draw();
  return root;
}

export function cropScreen(id) {
  const f = fileOf(id), cut = [0, 0, 0, 0], shade = h('i', { className: 'cut' }), sheetOf = h('div', { className: 'proof' }, shade);
  const save = pill('Save', () => busy('Crop', async () => keep(await trim(await blobOf(f.media), cut.map(c => c / 100)), bare(f) + ' (cropped).pdf')), { tint: candy.Sky }); save.disabled = true;
  const slide = (label, i) => h('label', {}, h('span', {}, label), h('input', { type: 'range', min: 0, max: 40, value: 0, oninput: e => { cut[i] = +e.target.value; shade.style.inset = cut.map(c => c + '%').join(' '); save.disabled = !cut.some(Boolean); } }));
  const root = room('Crop', save); let doc;
  root.append(h('div', { className: 'work' }, sheetOf, h('div', { className: 'panel sliders' }, slide('Top', 0), slide('Bottom', 2), slide('Left', 3), slide('Right', 1)), h('p', { className: 'tell' }, 'Every page is trimmed the same way. The original file stays as it is.')));
  readPdf(f).then(async d => { doc = d; sheetOf.prepend(await drawPage(d, 1, 900)); }).catch(() => toast('This PDF won’t open. It may be damaged or locked.'));
  root.quit = () => doc?.loadingTask.destroy();
  return root;
}

// ---- fill & sign ----------------------------------------------------------------------------------
/** A pad to sign on; gives the ink alone, as a PNG canvas cut to its edges. */
function drawSignature(then) {
  const c = h('canvas', { className: 'pad', width: 1200, height: 480, ariaLabel: 'Sign here' }), g = c.getContext('2d'); let inked = false, last = null;
  Object.assign(g, { lineWidth: 9, lineCap: 'round', lineJoin: 'round', strokeStyle: '#14224d' });
  const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.onpointerdown = e => { e.preventDefault(); c.setPointerCapture(e.pointerId); last = at(e); inked = true; g.beginPath(); g.moveTo(...last); g.lineTo(last[0] + 0.1, last[1]); g.stroke(); };
  c.onpointermove = e => { if (!last) return; const p = at(e); g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p; };
  c.onpointerup = c.onpointercancel = () => { last = null; };
  dialog({ title: 'Your signature', name: 'signature', tint: candy.Grape, body: h('div', {}, c, h('button', { className: 'textbutton', type: 'button', onclick: () => { g.clearRect(0, 0, c.width, c.height); inked = false; } }, 'Clear')), yes: 'Use it', go: () => {
    if (!inked) { toast('Sign in the box first.'); return false; }
    then(tight(c));
  } }).classList.add('roomy');
}
function tight(c) {
  const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height); let l = c.width, t = c.height, r = 0, b = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3]) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  const out = h('canvas', { width: r - l + 9, height: b - t + 9 });
  out.getContext('2d').drawImage(c, 4 - l, 4 - t);
  return out;
}
function wordsAsInk(text) {
  const c = h('canvas'), g = c.getContext('2d'), face = '500 64px Outfit, system-ui, sans-serif', rows = text.split('\n');
  g.font = face; c.width = Math.ceil(Math.max(...rows.map(r => g.measureText(r).width))) + 12; c.height = rows.length * 80 + 8;
  g.font = face; g.fillStyle = '#14224d'; rows.forEach((r, i) => g.fillText(r, 6, i * 80 + 64));
  return c;
}
export function signScreen(id) {
  const f = fileOf(id), list = h('div', { className: 'pages' }), marks = [], save = pill('Save', done, { tint: candy.Sky }), root = room('Fill & sign', save); let doc, gone = false;
  save.disabled = true;
  /** Puts ink in the middle of the page in view, to be dragged into place. */
  function place(ink, share) {
    const pages = [...list.children], mid = root.getBoundingClientRect().top + root.clientHeight / 2, page = pages.find(p => p.getBoundingClientRect().bottom > mid) || pages.at(-1);
    if (!page) return;
    const tallness = () => ink.height / ink.width * page.clientWidth / page.clientHeight, m = { page: pages.indexOf(page), ink, w: share, h: 0, x: 0.5 - share / 2, y: 0 };
    m.h = m.w * tallness();
    m.y = Math.min(1 - m.h, Math.max(0, (mid - page.getBoundingClientRect().top) / page.clientHeight - m.h / 2));
    const fit = () => { box.style.cssText = `left:${m.x * 100}%;top:${m.y * 100}%;width:${m.w * 100}%;height:${m.h * 100}%`; };
    const grip = h('i', { className: 'size', ariaHidden: 'true' }), box = h('div', { className: 'ink', tabIndex: 0, ariaLabel: 'Drag to move. Arrow keys also move it.' }, ink, h('button', { ariaLabel: 'Remove', onclick: () => { box.remove(); marks.splice(marks.indexOf(m), 1); save.disabled = !marks.length; } }, icon('x', 14)), grip);
    const drag = (start, sizing) => { const x0 = start.clientX, y0 = start.clientY, o = { ...m }; start.preventDefault(); start.stopPropagation(); box.setPointerCapture(start.pointerId);
      box.onpointermove = e => {
        const dx = (e.clientX - x0) / page.clientWidth, dy = (e.clientY - y0) / page.clientHeight;
        if (sizing) { m.w = Math.min(1 - m.x, Math.max(0.04, o.w + dx)); m.h = m.w * tallness(); } else { m.x = Math.min(1 - m.w, Math.max(0, o.x + dx)); m.y = Math.min(1 - m.h, Math.max(0, o.y + dy)); }
        fit();
      };
      box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; }; };
    box.onpointerdown = e => { if (!e.target.closest('button')) drag(e, e.target === grip); };
    box.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); m.x = Math.min(1 - m.w, Math.max(0, m.x + d[0] * 0.01)); m.y = Math.min(1 - m.h, Math.max(0, m.y + d[1] * 0.01)); fit(); };
    marks.push(m); save.disabled = false; fit(); page.append(box); box.focus({ preventScroll: true });
  }
  function done() { busy('Fill & sign', async () => { const ready = []; for (const m of marks) ready.push({ ...m, png: await new Promise(r => m.ink.toBlob(r, 'image/png')) }); keep(await stamp(await blobOf(f.media), ready), bare(f) + ' (signed).pdf'); }); }
  const write = () => { const t = h('textarea', { rows: 3, placeholder: 'What to write', ariaLabel: 'What to write' }); dialog({ title: 'Add text', name: 'type', tint: candy.Sky, body: h('div', {}, h('div', { className: 'field' }, t), prefs.suggest && h('div', { className: 'pair words' }, knownWords().slice(0, 6).map(w => h('button', { type: 'button', className: 'chip glass', onclick: () => { t.value = w; t.focus(); } }, w)))), yes: 'Add', go: () => { if (!t.value.trim()) { t.focus(); return false; } learnWord(t.value.trim()); const ink = wordsAsInk(t.value.trim()); place(ink, Math.min(0.9, ink.width / 64 * 12 / 595)); } }); };
  const tick = () => { const c = h('canvas', { width: 100, height: 100 }), g = c.getContext('2d'); Object.assign(g, { lineWidth: 12, lineCap: 'round', lineJoin: 'round', strokeStyle: '#14224d' }); g.beginPath(); g.moveTo(16, 54); g.lineTo(40, 78); g.lineTo(84, 22); g.stroke(); place(c, 0.035); };
  root.append(list, h('div', { className: 'bar glass signbar' }, pill('Signature', () => drawSignature(c => place(c, 0.32)), { name: 'signature' }), pill('Text', write, { name: 'type' }), pill('Tick', tick, { name: 'check' }), pill('Date', () => place(wordsAsInk(today()), 0.16), { name: 'clock' })));
  readPdf(f).then(async d => {
    doc = d;
    for (let n = 1; n <= d.numPages && !gone; n++) { const v = (await d.getPage(n)).getViewport({ scale: 1 }), p = h('div', { className: 'sheetpage', style: `aspect-ratio:${v.width} / ${v.height}` }); list.append(p); p.prepend(await drawPage(d, n, Math.min(1400, p.clientWidth * Math.min(devicePixelRatio || 1, 2) || 800))); }
  }).catch(() => { if (!gone) toast('This PDF won’t open. It may be damaged or locked.'); });
  root.quit = () => { gone = true; doc?.loadingTask.destroy(); };
  return root;
}
