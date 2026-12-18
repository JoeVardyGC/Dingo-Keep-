// The shell: which screen shows, and what is drawn again when something changes.
import { CLIENT_ID } from './config.js';
import { fileOf, folderOf, installed, isEmpty, locked, note, openCopy, remembered, removeNote, S, signIn, speakThrough, start, tried, tryDemo, watch } from './store.js';
import { $, applyLook, setPref, takeLook, h, menuOpen, prefs, toast } from './ui.js';
import { back, go, nav, onMove, swap } from './nav.js';
import { deskScreen, drawCards, drawDock, drawState, fanOpen, newDock, newNote, openSearch, setFan } from './desk.js';
import { growAll, noteScreen } from './editor.js';
import { firstHello, nameMe, thoughtsScreen, todayScreen } from './pages.js';
import { lockNow } from './lock.js';
import { picked, settledIn, welcome, welcomed } from './welcome.js';
import { takeShared } from './shared.js';
import { openAsked, ringSoon } from './keep.js';
import { quiet } from './recorder.js';
import { filesScreen } from './files.js';
import { canInstall, install } from './install.js';
import { isVaulted, lockNote, lockVault, unlockedCount } from './vault.js';

speakThrough(toast); applyLook();
const layers = { base: null, settings: null, note: null, map: null, photo: null, file: null, tool: null }, keys = {}, seq = {};
let stale = false;
const TOOL = {
  scan: () => import('./scan.js').then(m => m.scanScreen), qr: () => import('./scan.js').then(m => m.qrScreen),
  combine: () => import('./tools.js').then(m => m.combineScreen), organise: () => import('./tools.js').then(m => m.organiseScreen),
  crop: () => import('./tools.js').then(m => m.cropScreen), sign: () => import('./tools.js').then(m => m.signScreen),
};
const make = {
  base: () => (nav.page === 'today' ? todayScreen() : nav.page === 'thoughts' ? thoughtsScreen() : nav.page === 'habits' ? import('./habits.js').then(m => m.habitsScreen()) : nav.page === 'files' ? filesScreen() : nav.page === 'tools' ? import('./tools.js').then(m => m.toolsScreen()) : nav.page === 'bin' ? import('./bin.js').then(m => m.binScreen()) : deskScreen()),
  settings: () => import('./settings.js').then(m => m.settingsScreen()),
  note: () => (note(nav.note)?.kind === 'Map' ? import('./mapeditor.js').then(m => m.mapEditor(nav.note)) : noteScreen(nav.note)),
  map: () => import('./mapeditor.js').then(m => m.mapEditor(nav.note, note(nav.note))),
  photo: () => import('./photoeditor.js').then(m => m.photoScreen(nav.note, nav.photo)),
  file: () => import('./viewer.js').then(m => m.viewer(nav.file)),
  tool: () => TOOL[nav.tool.name]().then(fn => fn(nav.tool.id)),
};
const keyOf = () => ({
  base: nav.page === 'desk' ? `desk ${nav.folder || nav.shelf}` : nav.page, settings: nav.settings ? String(nav.settings) : '', note: nav.note && note(nav.note) ? nav.note : '',
  map: nav.map && note(nav.note) ? nav.note : '', photo: nav.photo && note(nav.note)?.images?.includes(nav.photo) ? nav.photo : '',
  file: nav.file && fileOf(nav.file) ? nav.file : '', tool: nav.tool && TOOL[nav.tool.name] && (!nav.tool.id || fileOf(nav.tool.id)) ? `${nav.tool.name} ${nav.tool.id || ''}` : '',
});
function syncInert() {
  const top = Object.values(layers).findLast(Boolean);
  for (const e of Object.values(layers)) if (e) e.inert = e !== top;
  if (stale && top === layers.base) refresh();
}
function mountLayer(k, e, old, had) {
  layers[k] = e; e.style.zIndex = Object.keys(layers).indexOf(k) + 1;
  if (k === 'base') { e.id = 'screen'; old?.remove(); } else if (!had) e.classList.add('push');
  $('#app').append(e); growAll(e);
  if (k === 'base') { if (nav.page === 'desk') drawCards(true); drawState(); }
  if (k === 'note') { const n = note(nav.note), t = e.querySelector('textarea.name'); if (t && !locked(n) && isEmpty(n)) t.focus(); }
  syncInert();
  drawDock();
}
function draw(was) {
  if (!S.account) return;
  if (nav.folder && !folderOf(nav.folder)) return swap({ folder: '' });
  if (was?.note && was.note !== nav.note) left(was.note);
  const next = keyOf();
  document.documentElement.dataset.page = nav.page;
  for (const k of Object.keys(layers)) {
    if (keys[k] === next[k]) continue;
    const old = layers[k], had = keys[k], turn = (seq[k] = (seq[k] || 0) + 1);
    old?.quit?.();
    keys[k] = next[k]; layers[k] = null;
    if (next[k]) {
      const built = make[k]();
      if (built && typeof built.then === 'function') {
        built.then(e => { if (seq[k] === turn && keys[k] === next[k] && e) mountLayer(k, e, old, had); }, () => toast('Couldn’t open that screen. Check your connection and try again.'));
      } else if (built) mountLayer(k, built, old, had);
    }
    if (old && k !== 'base') { if (next[k]) old.remove(); else { old.inert = true; old.classList.add('pop'); setTimeout(() => old.remove(), 260); } }
  }
  syncInert();
  if (was?.photo && !nav.photo && layers.note) again('note');
  drawDock();
}
/** A layer built afresh, where it stands. */
function again(k) {
  const old = layers[k]; if (!old) return;
  const turn = (seq[k] = (seq[k] || 0) + 1), built = make[k]();
  const swapIn = e => {
    if (seq[k] !== turn || layers[k] !== old || !e) return;
    const at = old.scrollTop;
    old.quit?.();
    e.style.zIndex = old.style.zIndex; old.replaceWith(e); layers[k] = e; growAll(e); e.scrollTop = at;
    syncInert();
  };
  if (built && typeof built.then === 'function') built.then(swapIn); else swapIn(built);
}
/** A new note left without a word in it isn't kept, as on the phone; vaulted notes lock on exit. */
function left(id) {
  const n = note(id);
  if (n && isEmpty(n) && !(n.kind === 'Map' && /"k":\[/.test(n.map || ''))) removeNote(id, false);
  lockNote(id);
}
function refresh() {
  if (document.body.classList.contains('dragging')) return setTimeout(refresh, 400);
  stale = false;
  if (nav.page === 'desk') drawCards(); else layers.base?.refresh ? layers.base.refresh() : again('base');
}
let shown = '', chosen = [];
/** The look kept with the notes, then whatever was picked on the way in. */
async function settle() {
  await takeLook();
  await new Promise(r => setTimeout(r)); // once signing in has seen that all is saved, and laid out a new person's first cards
  const saved = S.status === 'saved', p = saved && picked();
  if (p) { chosen = Object.keys(p); setPref(p); }
  // only once their own look has come from Drive: it may know their name already
  if (saved && !S.demo) helloSoon();
}
let waiting = 0;
function helloSoon() { clearTimeout(waiting); if (!prefs.greeted) waiting = setTimeout(() => { if (!S.account) return; firstHello(); if (!prefs.greeted && !document.querySelector('.box input[autocomplete=given-name]')) helloSoon(); }, 1200); }
watch(what => {
  if (what === 'remote') settle();
  if (what === 'open') { settledIn(); $('#app').replaceChildren(); document.body.classList.remove('welcoming'); $('#app').classList.add('arriving'); setTimeout(() => $('#app').classList.remove('arriving'), 700); draw(); lockNow(); takeShared(); openAsked(); ringSoon(); return; }
  if (what === 'new') { for (const step of chosen) tried(step); return; }
  if (what === 'status') { drawState(); if (nav.settings) layers.settings?.refresh(); return; }
  if (nav.note || nav.settings || nav.file || nav.tool) stale = true; else refresh();
  if (nav.file && !fileOf(nav.file)) { if (what === 'remote') { toast('This file was deleted on another device.'); back(); } return; }
  // the same file with its words read, or changed on another device: shown again from where it was
  if (nav.file && layers.file?.media && layers.file.media !== fileOf(nav.file).media) { layers.file.quit?.(); again('file'); }
  layers.file?.refresh();
  if (what === 'local') { shown = JSON.stringify(note(nav.note)); return; }
  if (nav.folder && !folderOf(nav.folder)) return back();
  if (!nav.note) return;
  const n = note(nav.note), is = JSON.stringify(n);
  if (!n) { toast('This note was deleted on another device.'); return back(); }
  // newer words from another device take their place, unless someone is typing here
  if (is !== shown && !layers.note?.contains(document.activeElement?.closest('textarea,input')) && !nav.photo) { if (layers.note?.refresh) layers.note.refresh(); else again('note'); }
  shown = is;
});
onMove(was => { quiet(); shown = JSON.stringify(note(nav.note)); draw(was); });
addEventListener('look', () => { if (nav.page === 'desk') drawCards(); else again('base'); layers.note?.repaint?.(); if (nav.settings) layers.settings?.refresh(); });

addEventListener('keydown', e => {
  if (!S.account || menuOpen() || document.querySelector('dialog[open]')) return;
  const field = e.target.matches?.('input,textarea'), mod = e.ctrlKey || e.metaKey;
  if (e.key === 'Escape') { if (fanOpen()) return setFan(false); if (nav.photo) return layers.photo.leave(); if (field) return e.target.blur(); if (nav.depth) back(); }
  else if (mod && e.key.toLowerCase() === 'k' && nav.page === 'desk' && !nav.note && !nav.settings && !nav.file && !nav.tool) { e.preventDefault(); openSearch(); }
  else if (!field && !mod && !e.altKey && !nav.note && !nav.settings && !nav.file && !nav.tool && e.key.toLowerCase() === 'n') { e.preventDefault(); newNote('Text'); }
});

addEventListener('nameme', nameMe);
addEventListener('noteswap', e => { if (!e.detail || nav.note === e.detail) again('note'); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden' || !unlockedCount()) return;
  const openNote = nav.note ? note(nav.note) : null;
  if (openNote && isVaulted(openNote)) {
    layers.note?.quit?.();
    lockVault();
    again('note');
  } else {
    lockVault();
  }
});
addEventListener('home', () => { stale = true; newDock(); if (keys.base === `desk ${nav.shelf}`) { keys.base = ''; draw(nav); } });
addEventListener('pointerdown', e => { if (prefs.haptics && e.pointerType === 'touch' && e.target.closest?.('button,[role=button],a')) navigator.vibrate?.(8); }, { passive: true });

// ---- opening -----------------------------------------------------------------------------------
document.body.classList.add('welcoming');
const hello = () => $('#app').replaceChildren(h('div', { className: 'page welcome' }, h('div', {}, h('img', { className: 'emblem', src: 'icon.svg', alt: '' }), h('h1', {}, remembered() ? 'Welcome back to Dingo' : 'Sign in to Dingo'),
  h('p', {}, 'Notes, lists, voice memos, photos and PDFs in one beautiful place, kept in your own Google Drive.'),
  h('div', { className: 'pair' }, h('button', { className: 'pill google', onclick: signIn }, h('img', { src: 'assets/img/google.svg', alt: '', width: 20, height: 20 }), remembered() ? 'Continue with Google' : 'Sign in with Google'), h('button', { className: 'pill glass', onclick: tryDemo }, 'Try without signing in'), canInstall() && h('button', { className: 'pill glass', onclick: install }, 'Install Dingo')),
  h('p', { className: 'small' }, 'The app can only open its own folder in your Drive. ', h('a', { href: '../privacy.html' }, 'Privacy policy')))));
addEventListener('installable', () => { if (!S.account && document.querySelector('.welcome')) hello(); else if (nav.settings) layers.settings?.refresh(); });
swap({ page: 'desk', folder: '', note: null, map: null, photo: null, file: null, tool: null, settings: false, depth: 0 });
// the canvases measure their words, so the faces must be here first
document.fonts.load('500 15px Outfit').then(() => dispatchEvent(new Event('fonts')));
const loadGoogle = () => { if (CLIENT_ID && !window.google?.accounts) document.head.append(h('script', { src: 'https://accounts.google.com/gsi/client', async: true })); };
loadGoogle(); addEventListener('online', loadGoogle);
// the installed app goes straight to its own copy of the notes; ?demo=1 opens the local sandbox directly
const wantsDemo = new URLSearchParams(location.search).get('demo') === '1';
if (wantsDemo && !S.account) {
  history.replaceState(null, '', location.pathname + location.hash);
  tryDemo();
} else if (!(installed && remembered() && await openCopy()) && !S.account) { hello(); if (!welcomed()) welcome(true); }
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js');
