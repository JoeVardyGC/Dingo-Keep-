// One file, open: a PDF's pages, a picture, or plain words.
import { add, blobOf, changeFile, fileOf, keepMedia, openedFile, whyNot } from './store.js';
import { bare, download, fileMenu, kindOf, share } from './files.js';
import { askText, candy, circle, h, icon, pill, prefs, toast } from './ui.js';
import { back, go, nav, swap } from './nav.js';
import { drawPage, findOn, openPdf, pageText } from './pdf.js';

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
  let zoom = 1, doc = null, gone = false, seen = 1, talking = 0, night = prefs.night, awake = null;
  const star = circle('star', 'Star', () => { changeFile(id, { starred: !fileOf(id).starred }); mark(); });
  star.classList.add('wideonly');
  const mark = () => { const on = !!fileOf(id)?.starred; star.classList.toggle('lit', on); star.ariaPressed = String(on); };
  const tool = n => () => go({ tool: { name: n, id } });
  const more = circle('ellipsis', 'More options', () => fileMenu(id, more, kind === 'pdf' ? [['Find', 'search', find], ['Fill & sign', 'signature', tool('sign')], ['Crop', 'crop', tool('crop')]]
    : kind === 'image' ? [['Edit photo', 'sliders-horizontal', editPicture]] : []));
  const tab = (name, label, act) => h('button', { onclick: act }, icon(name, 22), h('span', {}, label));
  const nightTab = tab(night ? 'sun' : 'moon', night ? 'Day mode' : 'Night mode', () => { night = !night; root.classList.toggle('night', night); nightTab.replaceChildren(icon(night ? 'sun' : 'moon', 22), h('span', {}, night ? 'Day mode' : 'Night mode')); });
  const tabs = h('nav', { className: 'filetabs glass', ariaLabel: 'PDF tools' }, nightTab, tab('headphones', 'Read aloud', () => (foot.hidden ? read() : stop())), tab('layout-grid', 'Organise', tool('organise')), tab('wrench', 'All tools', () => go({ page: 'tools', file: null })));
  const root = h('div', { className: 'page viewer' }, h('header', { className: 'top' }, circle('chevron-left', 'Back', back, 40, 22), h('span', { className: 'what' }, name, spot), kind === 'pdf' && circle('zoom-out', 'Smaller', () => setZoom(zoom / 1.25)), kind === 'pdf' && circle('zoom-in', 'Bigger', () => setZoom(zoom * 1.25)), star,
    navigator.canShare ? circle('share-2', 'Share', () => share(fileOf(id))) : circle('file-down', 'Download', () => download(fileOf(id))), more), body, foot, kind === 'pdf' && tabs);
  root.classList.toggle('night', night && kind === 'pdf'); root.classList.toggle('tabbed', kind === 'pdf');
  const stayOn = async () => { if (prefs.awake && !gone && document.visibilityState === 'visible') awake = await navigator.wakeLock?.request('screen').catch(() => null); };
  document.addEventListener('visibilitychange', stayOn); stayOn();
  const turn = by => body.querySelector(`[data-n="${Math.min(doc?.numPages || 1, Math.max(1, seen + by))}"]`)?.scrollIntoView({ behavior: 'smooth' });
  const keys = e => {
    if (kind !== 'pdf' || root.inert || document.querySelector('dialog[open]')) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 'f') { e.preventDefault(); find(); } else if (mod && (k === '+' || k === '=')) { e.preventDefault(); setZoom(zoom * 1.25); } else if (mod && k === '-') { e.preventDefault(); setZoom(zoom / 1.25); }
    else if (!mod && !e.target.matches?.('input,textarea') && ['n', 'pagedown', 'p', 'pageup'].includes(k)) { e.preventDefault(); turn(k === 'n' || k === 'pagedown' ? 1 : -1); }
  };
  addEventListener('keydown', keys);

  // ---- find
  let bar = null, hits = [], at = -1, search = 0;
  function find(words) {
    if (!doc) return;
    if (bar) return bar.querySelector('input').focus();
    const said = h('small', {}), box = h('input', { type: 'search', placeholder: 'Find in this PDF', ariaLabel: 'Find in this PDF', oninput: () => { clearTimeout(search); search = setTimeout(look, 250); }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.stopPropagation(); shut(); } } });
    const shut = () => { bar.remove(); bar = null; hits = []; drawHits(); };
    const step = by => { if (!hits.length) return; at = (at + by + hits.length) % hits.length; show(); };
    const show = () => { said.textContent = !box.value.trim() ? '' : !hits.length ? 'Not found' : prefs.findCount ? `${at + 1} of ${hits.length}` : ''; drawHits(); const m = hits[at], p = m && body.querySelector(`[data-n="${m.n}"]`); if (p) root.scrollTo({ top: p.offsetTop + m.y * p.offsetHeight - root.clientHeight / 3, behavior: 'smooth' }); };
    let turnNo = 0;
    const look = async () => {
      const mine = ++turnNo, q = box.value.trim().toLowerCase(), got = [];
      if (q) for (let n = 1; n <= doc.numPages; n++) { got.push(...await findOn(doc, n, q)); if (mine !== turnNo || gone || !bar) return; }
      hits = got; at = Math.max(0, hits.findIndex(x => x.n >= seen)); show();
    };
    bar = h('div', { className: 'findbar glass' }, icon('search', 18), box, said, h('button', { ariaLabel: 'Previous', onclick: () => step(-1) }, icon('chevron-up', 20)), h('button', { ariaLabel: 'Next', onclick: () => step(1) }, icon('chevron-down', 20)), h('button', { ariaLabel: 'Close', onclick: shut }, icon('x', 18)));
    root.append(bar);
    // opened from a search: straight to the words, without bringing up the keyboard
    if (typeof words === 'string') { box.value = words; look(); } else box.focus();
  }
  function drawHits() {
    body.querySelectorAll('.hit').forEach(x => x.remove());
    hits.forEach((m, i) => body.querySelector(`[data-n="${m.n}"]`)?.append(h('i', { className: 'hit' + (i === at ? ' now' : ''), style: `left:${m.x * 100}%;top:${m.y * 100}%;width:${m.w * 100}%;height:${m.h * 100}%` })));
  }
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
  const sharpen = () => body.querySelectorAll('.sheetpage').forEach(p => { if (p.near) paint(p); });
  /** The spot of the page under [x], [y] on the screen, to be kept there while the size changes. */
  function hold(x, y) {
    const all = [...body.children], far = r => Math.max(r.top - y, y - r.bottom, 0), p = all.reduce((a, b) => (far(b.getBoundingClientRect()) < far(a.getBoundingClientRect()) ? b : a), all[0]), r = p?.getBoundingClientRect();
    return r && { p, fx: (x - r.left) / r.width, fy: (y - r.top) / r.height };
  }
  function resize(z, spot, x, y) {
    zoom = Math.min(4, Math.max(0.5, z)); body.style.setProperty('--zoom', zoom);
    if (!spot) return;
    const r = spot.p.getBoundingClientRect(); root.scrollLeft += r.left + spot.fx * r.width - x; root.scrollTop += r.top + spot.fy * r.height - y;
  }
  function setZoom(z, x = root.clientWidth / 2, y = root.clientHeight / 2) { resize(z, hold(x, y), x, y); sharpen(); }
  // two fingers (or a trackpad's pinch) make the pages bigger, and only the pages: the buttons stay as they are
  if (kind === 'pdf' || kind === 'image') {
    let pinch = null, later = 0;
    const two = t => ({ d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
    root.classList.add('pinches');
    root.addEventListener('touchstart', e => { if (e.touches.length !== 2) return; e.preventDefault(); const t = two(e.touches); pinch = { d: t.d || 1, zoom, spot: hold(t.x, t.y) }; }, { passive: false });
    root.addEventListener('touchmove', e => { if (!pinch || e.touches.length !== 2) return; e.preventDefault(); const t = two(e.touches); resize(pinch.zoom * t.d / pinch.d, pinch.spot, t.x, t.y); }, { passive: false });
    const over = e => { if (pinch && e.touches.length < 2) { pinch = null; sharpen(); } };
    root.addEventListener('touchend', over); root.addEventListener('touchcancel', over);
    root.addEventListener('gesturestart', e => e.preventDefault());
    root.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); resize(zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 120), hold(e.clientX, e.clientY), e.clientX, e.clientY); clearTimeout(later); later = setTimeout(sharpen, 160); }, { passive: false });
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
        await new Promise(r => { const u = new SpeechSynthesisUtterance(part); u.rate = prefs.voiceRate; if (prefs.voiceLang) { u.lang = prefs.voiceLang; u.voice = speech.getVoices().find(v => v.lang === prefs.voiceLang) || null; } u.onend = u.onerror = r; speech.speak(u); });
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
    if (kind === 'image') { const pic = h('img', { className: 'whole', src: URL.createObjectURL(blob), alt: f.name, onload: () => pic.style.setProperty('--own', pic.naturalWidth + 'px') }); return body.append(pic); }
    if (kind === 'text') return body.append(h('pre', { className: 'plain' }, (await blob.text()).slice(0, 400_000)));
    if (kind === 'other') return body.append(h('div', { className: 'empty' }, h('h2', {}, 'Can’t be shown here'), h('p', {}, 'Download it to open it in another app.'), pill('Download', () => download(f), { tint: candy.Sky })));
    doc = await openPdf(blob, passwordFor(f));
    const v = (await doc.getPage(1)).getViewport({ scale: 1 });
    if (gone) return doc.loadingTask.destroy();
    if (fileOf(id) && f.pages !== doc.numPages) changeFile(id, { pages: doc.numPages });
    for (let n = 1; n <= doc.numPages; n++) { const p = h('div', { className: 'sheetpage', data: { n }, style: `aspect-ratio:${v.width} / ${v.height}` }); body.append(p); near.observe(p); inView.observe(p); }
    if (nav.find?.id === id) { const { words } = nav.find; swap({ find: null }); find(words); }
    if (nav.read) { swap({ read: false }); read(); }
  }
  fill().catch(e => { if (!gone) body.replaceChildren(h('div', { className: 'empty' }, h('h2', {}, 'This file won’t open'), h('p', {}, ['missing', 'offline'].includes(e.message) ? whyNot(e) : 'It may be damaged or locked. You can still download it.'), pill('Download', () => download(f), { tint: candy.Sky }))); });
  root.quit = () => { gone = true; stop(); removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', stayOn); awake?.release(); near.disconnect(); inView.disconnect(); doc?.loadingTask.destroy(); };
  root.media = f.media;
  root.refresh = () => { const now = fileOf(id); if (now) { name.textContent = bare(now); mark(); } };
  mark(); setTimeout(() => { if (fileOf(id)) openedFile(id); });
  return root;
}
