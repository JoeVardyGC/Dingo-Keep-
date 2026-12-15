// One file, open: a PDF's pages, a picture, or plain words.
import { add, blobOf, changeFile, fileOf, keepMedia, openedFile } from './store.js';
import { bare, download, fileMenu, kindOf, share } from './files.js';
import { askText, candy, circle, h, icon, pill, toast } from './ui.js';
import { back, go, nav, swap } from './nav.js';
import { drawPage, openPdf, pageText } from './pdf.js';

/** What a locked PDF's owner typed, kept for this visit only. */
const words = new Map();
export const passwordFor = f => wrong => new Promise(done => {
  if (words.has(f.id) && !wrong) return done(words.get(f.id));
  let given = null;
  const d = askText({ title: wrong ? 'That password didn’t work' : 'This PDF is locked', name: 'lock', tint: candy.Grape, hint: 'Password', yes: 'Open', go: v => { given = v; words.set(f.id, v); } });
  d.querySelector('input').type = 'password';
  d.addEventListener('close', () => done(given));
});
export function viewer(id) {
  const f = fileOf(id), kind = kindOf(f), body = h('div', { className: 'pages' }), name = h('b', {}, bare(f)), spot = h('small', {}), foot = h('div', { className: 'readbar glass', hidden: true });
  let zoom = 1, doc = null, gone = false, seen = 1, talking = 0;
  const star = circle('star', 'Star', () => { changeFile(id, { starred: !fileOf(id).starred }); mark(); });
  star.classList.add('wideonly');
  const mark = () => { const on = !!fileOf(id)?.starred; star.classList.toggle('lit', on); star.ariaPressed = String(on); };
  const tool = n => () => go({ tool: { name: n, id } });
  const more = circle('ellipsis', 'More options', () => fileMenu(id, more, kind === 'pdf' ? [['Read aloud', 'headphones', read], ['Fill & sign', 'signature', tool('sign')], ['Organise pages', 'layout-grid', tool('organise')], ['Crop', 'crop', tool('crop')], ['All tools', 'wrench', () => go({ page: 'tools', file: null })]]
    : kind === 'image' ? [['Edit photo', 'sliders-horizontal', editPicture]] : []));
  const root = h('div', { className: 'page viewer' }, h('header', { className: 'top' }, circle('chevron-left', 'Back', back, 40, 22), h('span', { className: 'what' }, name, spot), kind === 'pdf' && circle('zoom-out', 'Smaller', () => setZoom(zoom / 1.25)), kind === 'pdf' && circle('zoom-in', 'Bigger', () => setZoom(zoom * 1.25)), star,
    navigator.canShare ? circle('share-2', 'Share', () => share(fileOf(id))) : circle('file-down', 'Download', () => download(fileOf(id))), more), body, foot);
  async function editPicture() {
    const pic = keepMedia(await blobOf(f.media), f.name.split('.').pop().toLowerCase()), n = add('Text', { title: bare(f), images: [pic] });
    go({ file: null, note: n.id, photo: pic });
  }

  // pages are drawn as they come near, and let go when far
  const near = new IntersectionObserver(list => { for (const { target: p, isIntersecting: on } of list) { p.near = on; if (on) paint(p); else { p.drawn = 0; p.querySelector('canvas')?.remove(); } } }, { root, rootMargin: '900px 0px' });
  const inView = new IntersectionObserver(list => { for (const e of list) if (e.isIntersecting) { seen = +e.target.dataset.n; spot.textContent = `Page ${seen} of ${doc.numPages}`; } }, { root, rootMargin: '-45% 0px -45%' });
  async function paint(p) {
    const width = Math.round(Math.min(p.clientWidth * Math.min(devicePixelRatio || 1, 2), 2600));
    if (!width || p.drawn === width) return;
    p.drawn = width;
    try {
      const c = await drawPage(doc, +p.dataset.n, width);
      if (!gone && p.near && p.drawn === width) { p.querySelector('canvas')?.remove(); p.prepend(c); p.style.aspectRatio = `${c.width} / ${c.height}`; }
    } catch { p.drawn = 0; }
  }
  function setZoom(z) {
    const at = root.scrollTop / root.scrollHeight;
    zoom = Math.min(4, Math.max(0.5, z)); body.style.setProperty('--zoom', zoom); root.scrollTop = at * root.scrollHeight;
    body.querySelectorAll('.sheetpage').forEach(p => { if (p.near) paint(p); });
  }

  // ---- read aloud
  async function read() {
    if (!window.speechSynthesis || !doc) return toast('This browser can’t read aloud.');
    stop(); const mine = ++talking, speech = speechSynthesis; foot.hidden = false;
    const label = h('span', {}), play = h('button', { ariaLabel: 'Pause', onclick: () => { const held = speech.paused; if (held) speech.resume(); else speech.pause(); play.replaceChildren(icon(held ? 'pause' : 'play', 20)); play.ariaLabel = held ? 'Pause' : 'Play'; } }, icon('pause', 20));
    foot.replaceChildren(icon('volume-2', 20), label, play, h('button', { ariaLabel: 'Stop reading', onclick: stop }, icon('x', 20)));
    let said = false;
    for (let n = seen, from = seen; n <= doc.numPages && talking === mine; n++) {
      label.textContent = `Reading page ${n}`;
      const text = (await pageText(doc, n)).replace(/\s+/g, ' ');
      if (text && n !== from) body.querySelector(`[data-n="${n}"]`)?.scrollIntoView({ behavior: 'smooth' });
      for (const part of text.match(/[^.!?]+[.!?]*\s*/g) || []) {
        if (talking !== mine) break;
        said = true;
        await new Promise(r => { const u = new SpeechSynthesisUtterance(part); u.onend = u.onerror = r; speech.speak(u); });
      }
    }
    if (talking !== mine) return;
    if (!said) toast('There are no words to read. These pages are pictures.');
    stop();
  }
  function stop() { talking++; window.speechSynthesis?.cancel(); foot.hidden = true; }

  async function fill() {
    const blob = await blobOf(f.media);
    if (gone) return;
    if (kind === 'image') return body.append(h('img', { className: 'whole', src: URL.createObjectURL(blob), alt: f.name }));
    if (kind === 'text') return body.append(h('pre', { className: 'plain' }, (await blob.text()).slice(0, 400_000)));
    if (kind === 'other') return body.append(h('div', { className: 'empty' }, h('h2', {}, 'Can’t be shown here'), h('p', {}, 'Download it to open it in another app.'), pill('Download', () => download(f), { tint: candy.Sky })));
    doc = await openPdf(blob, passwordFor(f));
    const v = (await doc.getPage(1)).getViewport({ scale: 1 });
    if (gone) return doc.loadingTask.destroy();
    if (fileOf(id) && f.pages !== doc.numPages) changeFile(id, { pages: doc.numPages });
    for (let n = 1; n <= doc.numPages; n++) { const p = h('div', { className: 'sheetpage', data: { n }, style: `aspect-ratio:${v.width} / ${v.height}` }); body.append(p); near.observe(p); inView.observe(p); }
    if (nav.read) { swap({ read: false }); read(); }
  }
  fill().catch(e => { if (!gone) body.replaceChildren(h('div', { className: 'empty' }, h('h2', {}, 'This file won’t open'), h('p', {}, e.message === 'missing' ? 'It isn’t in your Drive yet. Open Dingo on the device you added it from.' : 'It may be damaged or locked. You can still download it.'), pill('Download', () => download(f), { tint: candy.Sky }))); });
  root.quit = () => { gone = true; stop(); near.disconnect(); inView.disconnect(); doc?.loadingTask.destroy(); };
  root.refresh = () => { const now = fileOf(id); if (now) { name.textContent = bare(now); mark(); } };
  mark(); setTimeout(() => { if (fileOf(id)) openedFile(id); });
  return root;
}
