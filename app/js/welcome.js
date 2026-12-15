// The welcome a new person sees once (ui/onboarding/Onboarding.kt), and again from Settings.
import { candy, h, icon, isDark, pill, prefs, setPref } from './ui.js';
import { S } from './store.js';
import { collection } from './files.js';

const mini = (tone, ...kids) => h('div', { className: `card t-${tone}` }, kids);
const PAGES = [
  ['Welcome to', 'Hello,', 'Dingo.', 'Your notes, lists, voice memos, photos and PDFs in one beautiful place.', () => [h('img', { className: 'emblem whole-name', src: 'assets/img/hello.svg', alt: '' })]],
  ['One desk', 'Everything you make,', 'together.', 'PDFs, notes, to-do lists, photos and voice notes live side by side, each on its own card.', () => [
    h('div', {}, mini('sage', h('h3', { className: 'dotty' }, 'To-Do'), h('p', { className: 'check done' }, h('i', {}, icon('check', 14)), h('span', {}, 'Vegetables')), h('p', { className: 'check' }, h('i'), h('span', {}, 'Fruits'))), collection('Files', 'butter')),
    h('div', {}, collection('Pdf', 'orchid'), mini('paper', h('h4', {}, 'Thought of the day'), h('p', { className: 'quote' }, '“Begin where you are.”')))]],
  ['Real PDF tools', 'Read, sign and', 'fill in.', 'Combine, split and sign PDFs, scan paper with your camera, read QR codes and have documents read aloud.', () => [['signature', 'lavender', 'Sign'], ['combine', 'sky', 'Combine'], ['camera', 'peach', 'Scan'], ['headphones', 'orchid', 'Listen']].map(([i, t, w]) => h('div', { className: `card tile t-${t}` }, icon(i, 72), h('h3', {}, w)))],
  ['Our promise', 'Yours, and', 'only yours.', 'Everything is kept in your own Google Drive. Sign in on a new phone or computer and it’s all there.', () => [h('ul', {}, ['No ads, ever', 'Free and open source', 'Dingo sees only its own folder in your Drive'].map(t => h('li', {}, icon('check', 18), t)))]],
  ['Make it yours', 'Pick your', 'colours.', 'Choose light or dark too. There are more colours in Settings, or use a photo of your own.', () => [themes()]],
];
const THEMES = [['Aurora', 'Aurora', 'Soft blue'], ['Lagoon', 'Lagoon', 'Sea green'], ['Ember', 'Ember', 'Warm sunset']];
const SEEN = 'dingo.seen', PICKED = 'dingo.picked';
/** Whether someone has signed in on this device: until then every visit starts with the welcome, in the browser and once installed. */
export const welcomed = () => { try { return !!localStorage.getItem(SEEN); } catch { return true; } };
export const settledIn = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* shown again next time */ } };
/** What was chosen before signing in, until it's with the notes; taken once. */
export function picked() { try { const p = JSON.parse(localStorage.getItem(PICKED)); localStorage.removeItem(PICKED); return p; } catch { return null; } }
function choose(fields) {
  setPref(fields); dispatchEvent(new Event('home'));
  if (!S.account) try { localStorage.setItem(PICKED, JSON.stringify({ ...JSON.parse(localStorage.getItem(PICKED) || '{}'), ...fields })); } catch { /* chosen again in Settings */ }
}
function themes() {
  const box = h('div', { className: 'themes', role: 'radiogroup', ariaLabel: 'Colours' }), mode = h('div', { className: 'segments', role: 'radiogroup', ariaLabel: 'Light or dark' });
  const draw = () => {
    box.closest('dialog')?.setAttribute('data-skin', prefs.wallpaper);
    box.replaceChildren(...THEMES.map(([v, name, about]) => h('button', { role: 'radio', ariaChecked: String(prefs.wallpaper === v), onclick: () => { choose({ wallpaper: v }); draw(); box.querySelector('[aria-checked=true]').focus(); } },
      h('i', { data: { skin: v }, ariaHidden: 'true' }, h('u'), h('u'), h('u'), h('u')), h('b', {}, name), h('small', {}, about))));
    mode.replaceChildren(...[['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => { const on = isDark() === (v === 'dark'); return h('button', { role: 'radio', ariaChecked: String(on), className: on ? 'on' : '', onclick: () => { choose({ theme: v }); draw(); mode.querySelector('.on').focus(); } }, t); }));
  };
  draw(); return h('div', { className: 'colours' }, box, mode);
}
let open = false;
/** [first]: before signing in, which comes next. */
export function welcome(first = false) {
  if (open) return;
  open = true; let at = 0;
  const d = h('dialog', { className: 'intro', onclose: () => { open = false; d.remove(); document.querySelector('.welcome .google')?.focus(); } });
  const draw = () => {
    const [eyebrow, title, accent, body, art] = PAGES[at], last = at === PAGES.length - 1;
    if (last) d.dataset.skin = prefs.wallpaper; else delete d.dataset.skin;
    d.replaceChildren(h('button', { className: 'skip', onclick: () => d.close() }, last ? '' : 'Skip'), h('div', { className: `art a${at}` }, art()), h('div', { className: 'say' }, h('small', {}, eyebrow), h('h2', {}, title, ' ', h('em', {}, accent)), h('p', {}, body)),
      h('div', { className: 'steps', ariaLabel: `Page ${at + 1} of ${PAGES.length}`, role: 'img' }, PAGES.map((_, i) => h('i', { className: i === at ? 'on' : '' }))), pill(last && !first ? 'Done' : 'Continue', () => { if (last) d.close(); else { at++; draw(); d.querySelector('.pill').focus(); } }, { tint: candy.Sky }));
  };
  draw(); document.body.append(d); d.showModal(); d.querySelector('.pill').focus();
}
