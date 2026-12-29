// The app's controls: glass, icons, menus, dialogs, sheets, toasts (ui/glass/*.kt).
import { keepLook, locked, S, tried, url } from './store.js';

export const $ = s => document.querySelector(s);
/** An element. Text always goes in as text, so nothing in a note can run as page code. */
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'data') Object.assign(e.dataset, v);
    else if (k === 'style') e.style.cssText = v;
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(2).filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
export function icon(name, size = 20) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  s.setAttribute('class', 'i'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', 'assets/icons.svg#' + name); s.append(u);
  return s;
}

// ---- this device's look ------------------------------------------------------------------------
const PRESETS = {
  Clear: { blur: 1, h: 1, a: 1, tint: 1, sat: 1.5 }, Frosted: { blur: 2.4, h: 1, a: 0.7, tint: 1.8, sat: 1.3 },
  Crystal: { blur: 0.3, h: 1.5, a: 1.6, tint: 0.6, sat: 1.7, split: true }, Lite: { blur: 0, h: 0, a: 0, tint: 1.4, sat: 1 },
};
export const presets = Object.keys(PRESETS);
const DEFAULTS = { theme: 'system', glass: 'Crystal', wallpaper: 'Aurora', solid: false, systemFont: false, clean: false, labels: false, haptics: true, shelves: [], shelvesOff: [], createOff: [], shortcut: 'Voice', thought: true, night: false, awake: false, findCount: true, readScans: true, voiceLang: '', voiceRate: 1, suggest: true, name: '', order: {}, picture: '', pictureName: '', greeted: 0 };
export const prefs = { ...DEFAULTS };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('dingo.look') || '{}')); } catch { /* the app's own look */ }
/** What goes to Drive: everything but the picture's bytes, which go as a file. */
const shared = () => { const { picture, ...look } = prefs; return look; };
export function setPref(fields) {
  Object.assign(prefs, fields);
  keep(); keepLook(shared());
  for (const [k, step] of [['theme', 'theme'], ['wallpaper', 'wallpaper'], ['name', 'name'], ['shelves', 'home'], ['shelvesOff', 'home'], ['createOff', 'home'], ['shortcut', 'home']]) if (k in fields) tried(step);
}
function keep() {
  try { localStorage.setItem('dingo.look', JSON.stringify(prefs)); } catch { toast('Couldn’t keep that on this device.'); }
  applyLook();
}
/** Takes up the look another device chose. */
export async function takeLook() {
  const look = S.lib.look;
  if (S.demo || !look) return;
  const next = Object.fromEntries(Object.keys(DEFAULTS).filter(k => k !== 'picture' && typeof look[k] === typeof DEFAULTS[k] && look[k] !== null).map(k => [k, look[k]]));
  if (Object.keys(next).every(k => JSON.stringify(next[k]) === JSON.stringify(prefs[k]))) return;
  if (next.pictureName && next.pictureName !== prefs.pictureName) {
    try {
      const b = new Uint8Array(await (await fetch(await url(next.pictureName))).arrayBuffer()); let s = '';
      for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      next.picture = btoa(s);
    } catch { delete next.pictureName; if (next.wallpaper === 'Custom') delete next.wallpaper; }
  }
  Object.assign(prefs, next); keep(); dispatchEvent(new Event('look'));
}
const night = matchMedia('(prefers-color-scheme: dark)');
export const isDark = () => (prefs.theme === 'system' ? night.matches : prefs.theme === 'dark');
const BAR = { Liquid: '#d6e3fc', Opal: '#a9a4ea', Lagoon: '#5fb0cb', Ember: '#ee9a86', Bloom: '#d79ad4', Meadow: '#84b78c' };
const BAR_DARK = { Liquid: '#060714', Opal: '#0e0b22', Lagoon: '#06141f', Ember: '#1a0a12', Bloom: '#170a1e', Meadow: '#07150f' };
let pictureUrl = '', desk = null;
const light = hex => [1, 3, 5].reduce((n, i, k) => n + parseInt(hex.slice(i, i + 2), 16) * [.3, .59, .11][k], 0);
const blend = (a, b, part) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * part + parseInt(b.slice(i, i + 2), 16) * (1 - part)).toString(16).padStart(2, '0')).join('');
/** The linked desktop's colours { accent, soft }, or null for Dingo's own. */
export function wearDesk(colours) { desk = colours; applyLook(); dispatchEvent(new Event('look')); }
export function applyLook() {
  const root = document.documentElement, g = PRESETS[prefs.glass] || PRESETS.Crystal;
  root.dataset.theme = isDark() ? 'dark' : 'light';
  root.dataset.wallpaper = prefs.wallpaper; root.toggleAttribute('data-solid', prefs.solid || prefs.clean); root.toggleAttribute('data-clean', prefs.clean); root.toggleAttribute('data-labels', prefs.labels); root.toggleAttribute('data-system-font', prefs.systemFont);
  root.style.setProperty('--gblur', g.blur); root.style.setProperty('--gtint', g.tint); root.style.setProperty('--gsat', g.sat);
  const [deep, pale] = desk ? [desk.accent, desk.soft].sort((a, b) => light(a) - light(b)) : [];
  root.toggleAttribute('data-desk', !!desk);
  if (desk) { root.style.setProperty('--deskdeep', deep); root.style.setProperty('--deskpale', pale); }
  const bar = desk && prefs.wallpaper !== 'Custom' ? (isDark() ? blend(deep, '#05070c', .3) : blend(deep, '#ffffff', .3)) : isDark() ? (BAR_DARK[prefs.wallpaper] || '#0a0b1e') : (BAR[prefs.wallpaper] || '#a8bfe3');
  $('meta[name=theme-color]').content = bar; root.style.setProperty('--bar', bar);
  if (prefs.picture && prefs.wallpaper === 'Custom' && pictureUrl !== prefs.picture.length) {
    const bytes = Uint8Array.from(atob(prefs.picture), c => c.charCodeAt(0));
    pictureUrl = prefs.picture.length;
    root.style.setProperty('--picture', `url(${URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }))})`);
  }
  lenses.forEach(w => { const e = w.deref(); if (e?.isConnected) bend(e); });
}
night.addEventListener('change', () => { applyLook(); dispatchEvent(new Event('look')); });

// ---- liquid glass ------------------------------------------------------------------------------
// What is behind a control is bent toward its rim, as a lens does. Chromium can bend a backdrop;
// other browsers keep the blur, the colour and the rim.
const canBend = !!window.chrome && CSS.supports('backdrop-filter', 'url(#a)');
const maps = new Map(), lenses = new Set();
const watcher = new ResizeObserver(list => list.forEach(e => bend(e.target)));
export function lens(e) { if (canBend) { lenses.add(new WeakRef(e)); watcher.observe(e); } return e; }
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, ...kids) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
function bend(e) {
  const g = PRESETS[prefs.glass] || PRESETS.Crystal, w = e.offsetWidth, h2 = e.offsetHeight;
  if (!g.a || prefs.solid || prefs.clean || !w || !h2 || w > 700) { e.style.backdropFilter = ''; return; }
  const r = Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0, w / 2, h2 / 2), id = `lens-${w}-${h2}-${Math.round(r)}-${prefs.glass}`;
  if (!maps.has(id)) { maps.set(id, filterFor(id, w, h2, r, 12 * g.h, 24 * g.a, g.split)); $('#lenses').append(maps.get(id)); }
  e.style.backdropFilter = `blur(${2 * g.blur}px) url(#${id}) saturate(${g.sat})`;
}
function filterFor(id, w, hh, r, height, amount, split) {
  const c = document.createElement('canvas'), x2 = c.getContext('2d');
  c.width = w; c.height = hh;
  const d = x2.createImageData(w, hh), hx = w / 2, hy = hh / 2;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const px = x + 0.5 - hx, py = y + 0.5 - hy, qx = Math.abs(px) - (hx - r), qy = Math.abs(py) - (hy - r);
    const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)), sd = out + Math.min(Math.max(qx, qy), 0) - r, i = (y * w + x) * 4;
    let nx = 0, ny = 0, m = 0;
    if (sd < 0 && -sd < height) {
      if (qx > 0 && qy > 0) { nx = qx / (out || 1); ny = qy / (out || 1); } else if (qx > qy) nx = 1; else ny = 1;
      nx *= Math.sign(px); ny *= Math.sign(py);
      const t = 1 + sd / height; m = 1 - Math.sqrt(1 - t * t);
    }
    d.data[i] = 128 - nx * m * 127; d.data[i + 1] = 128 - ny * m * 127; d.data[i + 2] = 128; d.data[i + 3] = 255;
  }
  x2.putImageData(d, 0, 0);
  const move = (scale, result) => svg('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale, xChannelSelector: 'R', yChannelSelector: 'G', result });
  const only = (from, n, result) => svg('feColorMatrix', { in: from, type: 'matrix', result, values: [0, 1, 2].map(i => [0, 1, 2].map(j => (i === j && i === n ? 1 : 0)).join(' ') + ' 0 0').join(' ') + ' 0 0 0 1 0' });
  const f = svg('filter', { id, x: 0, y: 0, width: w, height: hh, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' },
    svg('feImage', { href: c.toDataURL(), x: 0, y: 0, width: w, height: hh, result: 'map', preserveAspectRatio: 'none' }));
  const s = amount * 2;
  // red and blue bend a little apart: the colour fringe of real crystal
  if (split) f.append(move(s * 1.1, 'r'), only('r', 0, 'r1'), move(s, 'g'), only('g', 1, 'g1'), move(s * 0.9, 'b'), only('b', 2, 'b1'),
    svg('feBlend', { in: 'r1', in2: 'g1', mode: 'screen', result: 'rg' }), svg('feBlend', { in: 'rg', in2: 'b1', mode: 'screen' }));
  else f.append(move(s, 'all'));
  return f;
}

/** A round glass button. */
export const circle = (name, label, onclick, size = 40, glyph = 20) => lens(h('button', { className: 'glass circle', ariaLabel: label, title: label, style: `width:${size}px;height:${size}px`, onclick }, typeof name === 'string' ? icon(name, glyph) : name));
export const back = go => circle('chevron-left', 'Back', go, 40, 22);
/** A glass capsule; [tint] makes it the vivid one. */
export const pill = (label, onclick, { tint, name, type } = {}) => h('button', { className: 'pill' + (tint ? ' vivid' : ' glass'), style: tint ? `--tint:${tint}${BRIGHT.includes(tint) ? ';--on:#172033;--deep:100%' : [candy.Tomato, candy.Bubblegum].includes(tint) ? ';--deep:76%' : ''}` : null, type: type || 'button', onclick }, name && icon(name, 18), label);
/** Too light for white words: these get dark ones. */
const BRIGHT = ['#FF9F0A', '#FFC21A', '#34C759', '#00BFB3'];
export const candy = { Tomato: '#FF5B4F', Tangerine: '#FF9F0A', Lemon: '#FFC21A', Lime: '#34C759', Mint: '#00BFB3', Sky: '#0A84FF', Grape: '#5E5CE6', Bubblegum: '#FF4F8B' };

// ---- menus, dialogs, sheets, toasts --------------------------------------------------------------
let closeMenu = null;
/** A menu unfolding from [anchor] (an element, or {x, y}). Items: [label, icon, action, {danger, ticked, glyph}]. */
export function menu(anchor, items) {
  closeMenu?.();
  const from = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
  const was = document.activeElement, rows = items.filter(Boolean).map(([label, name, go, o = {}]) => h('button', { role: 'menuitem', className: o.danger ? 'danger' : '', onclick: () => { close(); go(); } },
    h('span', { className: 'mi' }, o.glyph || (name ? icon(name) : '')), h('span', {}, label), o.ticked && icon('check', 18)));
  const box = h('div', { className: 'menu', role: 'menu' }, rows), veil = h('div', { className: 'veil', onpointerdown: e => { e.preventDefault(); close(); }, oncontextmenu: e => e.preventDefault() });
  const keys = e => {
    const i = rows.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'Tab') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); rows.at((i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1)) % rows.length)?.focus(); }
  };
  const close = () => {
    if (closeMenu !== close) return;
    closeMenu = null; veil.remove(); document.removeEventListener('keydown', keys, true); box.classList.add('out'); setTimeout(() => box.remove(), 180);
    if (box.contains(document.activeElement) && was?.isConnected) was.focus({ preventScroll: true });
  };
  closeMenu = close;
  document.body.append(veil, box);
  const W = box.offsetWidth, H = box.offsetHeight, right = from.left + from.right > innerWidth, up = from.bottom + 8 + H > innerHeight - 12 && from.top - 8 - H > 8;
  const x = Math.min(Math.max(12, right ? from.right - W : from.left), innerWidth - W - 12), y = up ? from.top - 8 - H : Math.max(12, Math.min(from.bottom + 8, innerHeight - H - 12));
  box.style.cssText = `left:${x}px;top:${y}px;transform-origin:${right ? 'right' : 'left'} ${up ? 'bottom' : 'top'}`;
  document.addEventListener('keydown', keys, true);
  rows[0]?.focus({ preventScroll: true });
}
export const menuOpen = () => !!closeMenu;

function modal(className, kids, onclose) {
  const d = h('dialog', { className, onclose: () => { d.remove(); onclose?.(); } }, kids);
  d.addEventListener('pointerdown', e => {
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
  });
  document.body.append(d); d.showModal();
  return d;
}
/** A dialog with a coloured mark. [go] returning false keeps it open. */
export function dialog({ title, name, tint = candy.Sky, body, yes, go, no = 'Cancel', danger }) {
  const colour = danger ? candy.Tomato : tint;
  const f = h('form', { method: 'dialog', onsubmit: e => { e.preventDefault(); if (go?.() !== false) d.close(); } },
    name && h('span', { className: 'blob', style: `background:${colour}` }, icon(name, 24)), h('h2', {}, title), typeof body === 'string' ? h('p', {}, body) : body,
    h('div', { className: 'ends' }, no && pill(no, () => d.close()), yes && pill(yes, null, { tint: colour, type: 'submit' })));
  const d = modal('box', [f]);
  f.querySelector('input')?.select();
  return d;
}
export function askText({ title, name, tint, value = '', hint, yes = 'Done', max = 80, empty = false, go }) {
  const i = h('input', { value, placeholder: hint, ariaLabel: hint, maxLength: max });
  return dialog({ title, name, tint, body: h('div', { className: 'field' }, i), yes, go: () => { const v = i.value.trim(); if (!v && !empty) { i.focus(); return false; } go(v); } });
}
/** A card rising from the foot of the screen. */
export function sheet(title, subtitle, kids) { const d = modal('sheet', [h('i', { className: 'grip' }), h('h2', {}, title), subtitle && h('p', { className: 'sub' }, subtitle), h('div', { className: 'sheetbody' }, kids)]); return d; }

let toastTimer;
export function toast(text, label, action) {
  const t = $('#toast');
  t.replaceChildren(h('span', {}, text), label ? h('button', { onclick: () => { t.className = ''; action(); } }, label) : '');
  // over a dialog, if one is open: only its own layer is above it
  t.hidePopover?.(); t.className = 'on'; t.showPopover?.();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, label ? 8000 : 3600);
}

// ---- small things ------------------------------------------------------------------------------
export function photo(name, alt = '') {
  const i = h('img', { alt, draggable: false });
  url(name).then(u => { i.src = u; }, () => i.replaceWith(h('span', { className: 'missing' }, 'Photo not in Drive yet')));
  return i;
}
export const glyph = (f, size) => h('span', { className: 'glyph' + (f.icon?.includes('.') ? ' pic' : ''), style: `width:${size}px;height:${size}px;font-size:${size * 0.8}px` }, f.icon?.includes('.') ? photo(f.icon) : f.icon || '📁');
const NAMES = { Text: 'Untitled note', List: 'To-Do', Voice: 'Voice note', Map: 'Mind map' };
export const titleOf = n => n.title?.trim() || (n.body || '').split('\n').find(l => l.trim())?.replace(/^# |\*\*/g, '').trim().slice(0, 80) || NAMES[n.kind] || NAMES.Text;
/** What a note is called outside itself: a locked one never shows its words. */
export const faceOf = n => titleOf(locked(n) ? { ...n, body: '' } : n);
export const clock = ms => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
export const shortDate = t => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
export const longDate = t => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** Text with its **bold** set; the stars go. */
export const words = t => t.split(/(\*\*.+?\*\*)/).map(p => (/^\*\*.+\*\*$/.test(p) ? h('b', {}, p.slice(2, -2)) : p));
export function saveAs(href, name) { h('a', { href, download: name.replace(/[\\/:*?"<>|]/g, ' ') }).click(); }
export function saveBlob(blob, name) { const u = URL.createObjectURL(blob); saveAs(u, name); setTimeout(() => URL.revokeObjectURL(u), 10_000); }
export const pickFiles = (accept, multiple, capture) => new Promise(done => {
  const i = h('input', { type: 'file', accept, multiple, capture, onchange: () => done([...i.files]), oncancel: () => done([]) });
  i.click();
});
/** A picked photo as a JPEG at most [max] px a side. */
export async function shrink(file, max = 2560, quality = 0.9) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return { blob: await new Promise(r => c.toBlob(r, 'image/jpeg', quality)), w: c.width, h: c.height };
}
export const signedIn = () => !!S.account;
