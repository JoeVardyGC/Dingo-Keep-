// Today, Thought of the day, and Settings (ui/home/DeskPages.kt, ui/desk/SettingsScreen.kt).
import { add, keepMedia, locked, note, patch, S, signIn, signOut, STATUS, sync, unsaved } from './store.js';
import { askText, back as backButton, candy, circle, clock, count, dialog, faceOf, h, icon, longDate, menu, photo, pickFiles, prefs, presets, setPref, shortDate, shrink, titleOf, toast } from './ui.js';
import { back, go, nav, swap } from './nav.js';
import { addPhotos, dots, newNote, noteMenu, pictures, record, voiceCard } from './desk.js';
import { thoughtFor } from './thoughts.js';

// The pages are set to the app's own mock, in its pixels: 491 to a screen's width, never wider than 480 px.
const FIT = 491 / 354, u = n => `calc(var(--k)*${Math.round(n * 100) / 100})`;
/** Outfit [size] (as the app fitted it) with its first baseline at [y]. */
const set = (text, y, size, { x, right, line, css = '', tag = 'div', ...more }) => {
  const f = size * FIT, l = line || f * 1.26;
  return h(tag, { ...more, className: 'at ' + (more.className || ''), style: `top:${u(y - (l - f * 1.26) / 2 - f)};font-size:${u(f)};line-height:${u(l)};${x !== undefined ? `left:${u(x)};` : 'left:0;right:0;text-align:center;'}${right !== undefined ? `right:${u(right)};` : ''}${css}` }, text);
};
/** Words whose last lines go soft, as the app's big titles do. */
const fade = (from, make) => [make('sharp', `-webkit-mask:linear-gradient(#000 ${from}%,transparent);mask:linear-gradient(#000 ${from}%,transparent);`), make('soft', `-webkit-mask:linear-gradient(transparent ${from}%,#000);mask:linear-gradient(transparent ${from}%,#000);`)];

export function todayScreen() {
  const [quote, more] = thoughtFor(), hour = new Date().getHours(), pic = pictures()[0], now = new Date();
  const hello = hour >= 5 && hour < 12 ? 'Good Morning' : hour >= 12 && hour < 17 ? 'Good Afternoon' : hour >= 17 && hour < 22 ? 'Good Evening' : 'Good Night';
  const todo = S.lib.notes.filter(n => n.kind === 'List' && !locked(n)).sort((a, b) => a.updated - b.updated).flatMap(n => (n.items || []).filter(i => !i.done && i.text.trim()));
  const dotsButton = circle(dots(), 'More options', () => menu(dotsButton, [['Thought of the day', 'sparkles', () => go({ page: 'thoughts' })], ['Your Dingo', 'layout-grid', () => go({ page: 'desk', folder: '' })], ['Files', 'files', () => go({ page: 'files' })], ['Tools', 'wrench', () => go({ page: 'tools' })], ['Settings', 'settings', () => go({ settings: true })]]));
  const toDesk = shelf => () => go({ page: 'desk', folder: '', shelf });
  return h('div', { className: 'page mock' }, h('header', { className: 'top' }, h('button', { className: 'mark', ariaLabel: 'Back to your desk', onclick: back }), dotsButton), h('div', { className: 'canvas' },
    set(prefs.name || 'Your name', 178, 15, { tag: 'button', className: 'who', css: `font-weight:300;text-transform:uppercase;letter-spacing:.01em;${prefs.name ? '' : 'opacity:.55;'}`, onclick: nameMe }),
    h('div', { className: 'hello' }, fade(55, (c, css) => set(hello, 264, 73, { line: 90, className: c, css: css + 'font-weight:500;padding:0 ' + u(20) + ';', ariaHidden: c === 'soft' ? 'true' : null }))),
    h('button', { className: 'today thought', onclick: () => go({ page: 'thoughts' }) }, set('Thought of the day', 42, 13.4, { x: 17, css: 'font-weight:500;color:#3B6593;' }), set(shortDate(now), 66, 10, { x: 17, css: 'color:#9D9591;' }),
      fade(48, (c, css) => set(`${quote} ${more}`.replace(/\*\*/g, ''), 112, 11.1, { x: 17, right: 14, line: 16 * FIT, className: c + ' clamp5', css, ariaHidden: c === 'soft' ? 'true' : null }))),
    h('button', { className: 'today latest', onclick: pic ? () => go({ note: pic.n.id }) : toDesk('Images') }, pic ? photo(pic.name) : icon('images', 56), set('Highlights', 37, 13.4, { x: 25, css: 'font-weight:500;' }), set(shortDate(pic?.n.updated || now), 61, 10.6, { x: 25, css: 'font-weight:500;' })),
    h('button', { className: 'today date', onclick: toDesk(todo.length ? 'Todo' : 'All') }, set(now.toLocaleDateString([], { weekday: 'long' }), 55, 37.6 * (now.toLocaleDateString([], { weekday: 'long' }).length > 8 ? 0.84 : 1), { x: 22, css: 'font-weight:700;letter-spacing:-.035em;' }), set(now.toLocaleDateString([], { day: 'numeric', month: 'short' }), 96, 32, { x: 22, css: 'font-weight:300;color:#737D87;' }),
      set(todo.length ? count(todo.length, 'to-do left', 'to-dos left') : 'Nothing left to do', 133, 13.4, { x: 22, css: 'font-weight:500;color:#3B6593;' }), todo[0] && set(todo[0].text, 153, 11.1, { x: 22, right: 16, className: 'one', css: 'color:#1E1515;' }), set('Daily Overview', 177, 11.1, { x: 22, css: 'color:#84909C;' }))));
}
const nameMe = () => askText({ title: 'Your name', name: 'user-round', tint: candy.Tangerine, value: prefs.name, hint: 'Shown above Today’s greeting', empty: true, go: v => { setPref({ name: v }); dispatchEvent(new Event('look')); } });

// ---- thought of the day ----------------------------------------------------------------------------
let shelf = 'Text', front = 0;
export function thoughtsScreen() {
  const root = h('div', { className: 'page mock thoughts' });
  const draw = () => {
    const all = S.lib.notes.filter(n => !locked(n)), notes = (shelf === 'Text' ? all.filter(n => n.kind === 'Text' && (n.title?.trim() || n.body?.trim() || n.images?.length)) : shelf === 'Images' ? all.filter(n => n.images?.length) : all.filter(n => n.kind === 'Voice')).sort((a, b) => (Number(!!b.thought) - Number(!!a.thought)) || b.updated - a.updated);
    if (front >= notes.length) front = 0;
    const more = circle('ellipsis', 'More options', () => menu(more, [['New note', 'square-pen', () => newNote('Text')], ['Record a voice note', 'mic', record], ['Today', 'sun', () => go({ page: 'today' })], ['Settings', 'settings', () => go({ settings: true })]]));
    const make = { Text: () => newNote('Text'), Images: async () => { const f = await pickFiles('image/*', true); if (f.length) { const n = add('Text'); await addPhotos(n.id, f); go({ note: n.id }); } }, Audios: record }[shelf];
    root.replaceChildren(h('header', { className: 'top' }, backButton(back), more), h('div', { className: 'canvas' },
      h('div', { className: 'hero' }, fade(50, (c, css) => set('Thought of the day', 239, 55.5, { line: 84, className: c, css: css + `font-weight:500;letter-spacing:-.016em;padding:0 ${u(40)};`, ariaHidden: c === 'soft' ? 'true' : null }))),
      h('nav', { className: 'chips' }, ['Text', 'Images', 'Audios'].map(k => h('button', { className: 'chip glass' + (k === shelf ? ' on' : ''), onclick: () => { shelf = k; front = 0; draw(); } }, k))),
      h('div', { className: 'deckroom' }, notes.length ? deck(notes, draw) : h('p', { className: 'none' }, 'Nothing here yet. Create one below.'), h('button', { className: 'createnew', onclick: make }, h('span', {}, icon('plus', 20), 'Create new')))));
  };
  root.refresh = draw; draw();
  return root;
}
function deck(notes, again) {
  const n = Math.min(3, notes.length), shown = Array.from({ length: n }, (_, i) => notes[(front + i) % notes.length]);
  const cards = shown.map((x, i) => { const c = x.kind === 'Voice' ? voiceCard(x) : thoughtCard(x, i === 0); c.classList.add('deckcard', 'd' + i); if (i) { c.inert = true; } return c; });
  const c = cards[0], next = side => { c.classList.add('thrown'); c.style.transform = `translateX(${side * 120}%) rotate(${side * 9}deg)`; setTimeout(() => { front = (front + 1) % notes.length; again(); }, 230); };
  if (n > 1) {
    let x0 = null, dx = 0;
    c.addEventListener('pointerdown', e => { if (!e.button) { x0 = e.clientX; dx = 0; } });
    c.addEventListener('pointermove', e => { if (x0 === null) return; dx = e.clientX - x0; if (Math.abs(dx) < 8 && !c.dataset.drag) return; if (!c.dataset.drag) { c.dataset.drag = '1'; c.setPointerCapture(e.pointerId); } c.style.transform = `translateX(${dx}px) rotate(${dx / c.offsetWidth * 9}deg)`; });
    const up = () => { if (x0 === null) return; x0 = null; if (!c.dataset.drag) return; setTimeout(() => { delete c.dataset.drag; }); if (Math.abs(dx) > c.offsetWidth / 4) next(Math.sign(dx)); else c.style.transform = ''; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('click', e => { if (c.dataset.drag) { e.stopPropagation(); e.preventDefault(); } }, true);
    c.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') next(e.key === 'ArrowLeft' ? -1 : 1); });
  }
  c.addEventListener('contextmenu', e => { e.preventDefault(); noteMenu(shown[0].id, { x: e.clientX, y: e.clientY }); });
  return h('div', { className: 'deck' }, cards.reverse());
}
function thoughtCard(n, active) {
  const lines = (n.body || '').split('\n').map(l => l.trim().replace(/^# /, '').replace(/\*\*/g, '')).filter(Boolean), text = n.title?.trim() ? lines : lines.slice(1);
  let lead = text[0] || '', rest = text.slice(1).join(' ');
  if (text.length === 1) { const m = lead.match(/^(.*?[.!?])\s+(.+)$/); if (m) [, lead, rest] = m; }
  const open = () => go({ note: n.id });
  return h('article', { className: 'thoughtcard', tabIndex: active ? 0 : -1, onclick: open, onkeydown: e => { if (e.key === 'Enter') open(); } }, h('h3', {}, titleOf(n)), h('time', {}, longDate(n.updated)), lead && h('p', { className: 'lead' }, lead), rest && h('p', { className: 'rest' }, rest),
    n.images?.length > 0 && h('div', { className: 'two' }, n.images.slice(0, 2).map(i => photo(i))), h('span', { className: 'pen' }, icon('pencil', 20)));
}

// A theme is a wallpaper and the card colours that go with it.
const SKINS = [['Opal', 'Opal'], ['Lagoon', 'Lagoon'], ['Ember', 'Ember'], ['Bloom', 'Bloom'], ['Meadow', 'Meadow'], ['Aurora', 'Sky'], ['Liquid', 'Liquid'], ['Custom', 'Your picture']];
// ---- settings --------------------------------------------------------------------------------------
export function settingsScreen() {
  const root = h('div', { className: 'page settings' });
  const row = (name, colour, label, act, { value, sub, on } = {}) => h('button', { className: 'row', onclick: act, role: on === undefined ? null : 'switch', ariaChecked: on === undefined ? null : String(on) }, h('i', { style: `--c:${colour}` }, icon(name, 19)), h('span', {}, label, sub && h('small', {}, sub)), value && h('em', {}, value), on === undefined ? icon('chevron-right', 18) : h('b', { className: 'switch' + (on ? ' on' : '') }));
  const flip = (name, colour, label, key, sub) => row(name, colour, label, () => change({ [key]: !prefs[key] }), { on: prefs[key], sub });
  const choose = (label, options, key) => h('div', { className: 'choice' }, h('h3', {}, label), h('div', { className: 'segments', role: 'radiogroup', ariaLabel: label }, options.map(([v, t]) => h('button', { role: 'radio', ariaChecked: String(prefs[key] === v), className: prefs[key] === v ? 'on' : '', onclick: () => change({ [key]: v }) }, t))));
  const skins = () => h('div', { className: 'choice' }, h('h3', {}, 'Theme'), h('div', { className: 'skins', role: 'radiogroup', ariaLabel: 'Theme' }, SKINS.map(([v, t]) => h('button', { role: 'radio', ariaChecked: String(prefs.wallpaper === v), data: { skin: v }, onclick: () => (v === 'Custom' ? ownPicture() : change({ wallpaper: v })) }, h('i', {}, v === 'Custom' && icon('image-plus', 24)), t))));
  const change = fields => { setPref(fields); draw(); };
  const ownPicture = async () => {
    const [f] = await pickFiles('image/*');
    if (!f) { if (prefs.picture) change({ wallpaper: 'Custom' }); return; }
    try {
      const b = new Uint8Array(await (await shrink(f, 1920, 0.8)).blob.arrayBuffer()); let s = '';
      for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      change({ picture: btoa(s), pictureName: S.demo ? '' : keepMedia(new Blob([b], { type: 'image/jpeg' }), 'jpg'), wallpaper: 'Custom' });
    } catch { toast('Couldn’t use that picture'); }
  };
  const leave = () => dialog({ title: S.demo ? 'Close the sample notes?' : 'Sign out of Google?', name: 'cloud', danger: true, yes: S.demo ? 'Close' : 'Sign out',
    body: S.demo ? 'Anything you changed in them is lost.' : unsaved() ? 'Your latest changes haven’t reached Google Drive. Signing out now loses them.' : 'Your notes stay in your Google Drive. Sign in again to open them.', go: signOut });
  const draw = () => {
    const at = root.scrollTop;
    root.replaceChildren(h('div', { className: 'sheetof' }, h('header', { className: 'top' }, backButton(back)), h('h1', { className: 'title' }, 'Settings'),
      h('h2', {}, 'Look & feel'), h('section', { className: 'panel' }, choose('Light or dark', [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], 'theme'), skins(), choose('Glass', presets.map(p => [p, p]), 'glass'),
        flip('type', candy.Grape, 'System font', 'systemFont', 'Use this device’s font instead of Outfit'), flip('contrast', candy.Sky, 'Reduce transparency', 'solid', 'Glass and floating bars go solid, nothing shows through')),
      h('h2', {}, 'Personalization'), h('section', { className: 'panel' }, row('user-round', candy.Tangerine, 'Your name', nameMe, { value: prefs.name })),
      h('h2', {}, 'Google Drive'), h('section', { className: 'panel' }, S.demo ? row('cloud', candy.Sky, 'Sample notes', () => toast('These notes live only in this tab.'), { value: 'Not saved' }) : row('cloud', candy.Sky, 'Signed in as', () => {}, { value: S.account }),
        S.status === 'signin' ? row('cloud', candy.Tomato, 'Sign in again to keep saving', signIn) : !S.demo && row('cloud-upload', candy.Mint, 'Sync now', () => sync(), { value: S.status === 'saved' ? 'Saved' : STATUS[S.status] }),
        h('p', {}, 'Notes, lists, voice memos, mind maps, files, folders and their pictures are kept in a hidden folder of your Google Drive that only Dingo can read.'), row('x', candy.Tomato, S.demo ? 'Close sample notes' : 'Sign out', leave)),
      h('h2', {}, 'About'), h('section', { className: 'panel' }, link('code-xml', candy.Grape, 'Dingo’s source code', 'https://github.com/JoeVardyGC/Dingo-Keep-'), link('code-xml', candy.Tangerine, 'Artefact, the app it’s based on', 'https://github.com/ArtefactApp/Artefact'), link('scroll-text', candy.Mint, 'Credits and licences', 'licences.html'), link('lock', candy.Sky, 'Privacy policy', '../privacy.html')),
      h('p', { className: 'credits' }, 'Built with friends: Artefact by Chethan616, PdfCraft for Android by the ArtCraft Team, storytold’s PdfCraft, WordCraft, DeckCraft, GridCraft and LightCraft, Kyant0’s liquid glass, Jakub Antalik’s bots, Lucide icons, Mozilla’s PDF.js, pdf-lib, jsQR and qrcode-generator. Dingo is not made or endorsed by the Artefact team.'), h('p', { className: 'credits' }, 'Developed by Musah Abubakar Sadik - Joe Vardy under Techloom Ghana. © 2026 Musah Abubakar Sadik - Joe Vardy, Techloom Ghana. Open source under the MIT licence.')));
    root.scrollTop = at;
  };
  const link = (name, colour, label, href) => h('a', { className: 'row', href, target: '_blank', rel: 'noopener' }, h('i', { style: `--c:${colour}` }, icon(name, 19)), h('span', {}, label), icon('external-link', 18));
  root.refresh = draw; draw();
  return root;
}
