// Today, Thought of the day, and Settings (ui/home/DeskPages.kt, ui/desk/SettingsScreen.kt).
import { add, locked, note, patch, S, tried } from './store.js';
import { askText, back as backButton, candy, circle, clock, count, dialog, faceOf, h, icon, longDate, menu, photo, pickFiles, prefs, presets, setPref, shortDate, shrink, titleOf, toast } from './ui.js';
import { back, go, nav, swap } from './nav.js';
import { addPhotos, dots, newNote, noteMenu, pictures, record, voiceCard } from './desk.js';
import { thoughtFor } from './thoughts.js';
import { reminders } from './keep.js';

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
  const todo = S.lib.notes.filter(n => n.kind === 'List' && !locked(n) && !n.filed).sort((a, b) => a.updated - b.updated).flatMap(n => (n.items || []).filter(i => !i.done && i.text.trim()));
  const soon = reminders().filter(n => n.remind < new Date().setHours(24, 0, 0, 0)).length;
  const dotsButton = circle(dots(), 'More options', () => menu(dotsButton, [['Habits', 'circle-dot', () => go({ page: 'habits' })], ['Thought of the day', 'sparkles', () => go({ page: 'thoughts' })], ['Your Desk', 'layout-grid', () => go({ page: 'desk', folder: '' })], ['Files', 'files', () => go({ page: 'files' })], ['Tools', 'wrench', () => go({ page: 'tools' })], ['Settings', 'settings', () => go({ settings: true })]]));
  const toDesk = shelf => () => go({ page: 'desk', folder: '', shelf });
  const day = now.toLocaleDateString([], { weekday: 'long' }), dateText = now.toLocaleDateString([], { day: 'numeric', month: 'short' });
  const dayEl = set(day, 55, 37.6, { x: 22, right: 16, css: `top:${u(8)};height:${u(48)};display:flex;align-items:flex-end;line-height:1.05;font-weight:700;letter-spacing:-.035em;` });
  const dateEl = set(dateText, 96, 32, { x: 22, right: 16, css: 'font-weight:300;color:#59636d;' });
  const dateCard = h('button', { className: 'today date', onclick: toDesk(todo.length ? 'Todo' : 'All') }, dayEl, dateEl,
    set(todo.length ? count(todo.length, 'to-do left', 'to-dos left') : 'Nothing left to do', 133, 13.4, { x: 22, right: 16, className: 'one', css: 'font-weight:500;color:#3B6593;' }), todo[0] && set(todo[0].text, 153, 11.1, { x: 22, right: 16, className: 'one', css: 'color:#1E1515;' }), set(soon ? count(soon, 'reminder today', 'reminders today') : 'Daily Overview', 177, 11.1, { x: 22, right: 16, className: 'one', css: 'color:#59636d;' }));
  const fit = (el, maxFont) => {
    if (!el.isConnected) return;
    el.style.fontSize = maxFont;
    const room = el.clientWidth, need = el.scrollWidth;
    if (room > 0 && need > room) {
      let px = parseFloat(getComputedStyle(el).fontSize) * (room / need) * 0.985;
      el.style.fontSize = `${Math.max(10, Math.floor(px * 100) / 100)}px`;
      if (el.scrollWidth > el.clientWidth) el.style.fontSize = `${Math.max(10, Math.floor(px * (el.clientWidth / el.scrollWidth) * 98) / 100)}px`;
    }
  };
  const fitAll = () => { fit(dayEl, u(37.6 * FIT)); fit(dateEl, u(32 * FIT)); };
  const ro = new ResizeObserver(fitAll);
  ro.observe(dateCard);
  document.fonts?.ready?.then(fitAll);
  const onFont = () => fitAll();
  addEventListener('fonts', onFont);
  requestAnimationFrame(fitAll);
  const two = n => String(n).padStart(2, '0'), todayKey = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const habitList = S.lib.habits || [];
  const sched = (hb, d) => (hb.repeat === 'weekdays' ? d.getDay() >= 1 && d.getDay() <= 5 : hb.repeat === 'weekends' ? d.getDay() === 0 || d.getDay() === 6 : hb.repeat === 'custom' && hb.days?.length ? hb.days.includes(d.getDay()) : true);
  const dueOn = (hb, d) => sched(hb, d) && Number(hb.logs?.[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`]) !== -1;
  const doneOn = (hb, k) => Number(hb.logs?.[k] || 0) >= (hb.mode === 'count' ? Math.max(1, Number(hb.target) || 1) : 1);
  const hDue = habitList.filter(x => dueOn(x, now)), hDone = hDue.filter(x => doneOn(x, todayKey)).length;
  const todayDow = now.getDay();
  const hDots = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - todayDow + i), k = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, future = i > todayDow;
    const dd = future ? [] : habitList.filter(x => dueOn(x, d)), dn = dd.filter(x => doneOn(x, k)).length;
    return h('i', { className: 'hb-px ' + (future || !dd.length || dn === 0 ? 'empty' : dn < dd.length ? 'l2' : 'l4') + (i === todayDow ? ' now' : '') });
  });
  const habitsTodayCard = h('button', { className: 'today t-habits', onclick: () => go({ page: 'habits' }) },
    h('span', { className: 'tc-label' }, icon('circle-dot', 14), 'Habits'),
    h('b', { className: 'tc-big' }, hDue.length ? `${hDone}/${hDue.length}` : '0'),
    h('small', { className: 'tc-sub' }, !hDue.length ? 'Tap to start a habit' : hDone === hDue.length ? 'All done today' : `${hDue.length - hDone} left today`),
    h('div', { className: 'tc-dots', ariaHidden: 'true' }, hDots));
  const todayJournal = S.lib.notes.find(n => !n.filed && n.kind === 'Text' && n.journalDate === todayKey);
  const journalSnippet = (todayJournal?.body || '').replace(/^# .*$/gm, '').replace(/\*\*/g, '').trim();
  const journalTodayCard = h('button', { className: 'today t-journal', onclick: () => import('./habits.js').then(m => m.openDailyJournal(now)) },
    h('div', { className: 'tc-row' }, h('span', { className: 'tc-label' }, icon('scroll-text', 14), 'Daily journal'), h('small', { className: 'tc-date' }, dateText)),
    h('p', { className: 'tc-body' }, journalSnippet && !/^How did today go\?$/i.test(journalSnippet) ? journalSnippet : 'Write or dictate how today went…'));
  const page = h('div', { className: 'page mock dayview' }, h('header', { className: 'top' }, h('button', { className: 'mark', ariaLabel: 'Back to your desk', onclick: back }), dotsButton), h('div', { className: 'canvas' },
    set(prefs.name || 'Your name', 178, 15, { tag: 'button', className: 'who', css: `font-weight:300;text-transform:uppercase;letter-spacing:.01em;${prefs.name ? '' : 'opacity:.85;'}`, onclick: nameMe }),
    h('div', { className: 'hello' }, fade(55, (c, css) => set(hello, 264, 73, { tag: c === 'sharp' ? 'h1' : 'div', line: 90, className: c, css: css + 'font-weight:500;padding:0 ' + u(20) + ';', ariaHidden: c === 'soft' ? 'true' : null }))),
    h('button', { className: 'today thought', onclick: () => go({ page: 'thoughts' }) }, set('Thought of the day', 42, 13.4, { x: 17, css: 'font-weight:500;color:#3B6593;' }), set(shortDate(now), 66, 10, { x: 17, css: 'color:#6c6562;' }),
      fade(62, (c, css) => set(`${quote} ${more}`.replace(/\*\*/g, ''), 112, 11.1, { x: 17, right: 14, line: 16 * FIT, className: c + ' clamp5', css, ariaHidden: c === 'soft' ? 'true' : null }))),
    h('button', { className: 'today latest', onclick: pic ? () => go({ note: pic.n.id }) : toDesk('Images') }, pic ? photo(pic.name) : icon('images', 56), set('Highlights', 37, 13.4, { x: 25, css: 'font-weight:500;' }), set(shortDate(pic?.n.updated || now), 61, 10.6, { x: 25, css: 'font-weight:500;' })),
    dateCard, habitsTodayCard, journalTodayCard));
  page.quit = () => { ro.disconnect(); removeEventListener('fonts', onFont); };
  return page;
}
/** Once, the first time someone is on their desk: what to call them. Their welcome then stands over the desk for two days. */
export function firstHello() {
  if (prefs.greeted || document.querySelector('dialog[open]')) return;
  const greet = fields => { setPref({ greeted: Date.now(), ...fields }); dispatchEvent(new Event('home')); };
  if (prefs.name) return greet();
  const i = h('input', { placeholder: 'Your name', ariaLabel: 'Your name', maxLength: 40, autocomplete: 'given-name' });
  dialog({ title: 'What should we call you?', name: 'user-round', tint: candy.Sky, body: h('div', {}, h('p', {}, 'Your name is shown on your desk and above Today’s greeting. You can change it in Settings.'), h('div', { className: 'field' }, i)), yes: 'Continue', no: 'Skip', go: () => { const name = i.value.trim().replace(/\s+/g, ' '); if (!name) { i.focus(); return false; } greet({ name }); } })
    .addEventListener('close', () => { if (!prefs.greeted) greet(); });
}
export const nameMe = () => askText({ title: 'Your name', name: 'user-round', tint: candy.Tangerine, value: prefs.name, hint: 'Shown above Today’s greeting', empty: true, go: v => { setPref({ name: v }); dispatchEvent(new Event('look')); } });

// ---- thought of the day ----------------------------------------------------------------------------
let shelf = 'Text', front = 0;
export function thoughtsScreen() {
  const root = h('div', { className: 'page mock thoughts' });
  const [quote, more1] = thoughtFor(), today = { id: '', own: true, kind: 'Text', title: 'Thought of the day', body: `${quote}\n${more1}`, updated: Date.now() };
  setTimeout(() => tried('thought'));
  const draw = () => {
    const all = S.lib.notes.filter(n => !locked(n) && !n.filed), notes = (shelf === 'Text' ? all.filter(n => n.kind === 'Text' && (n.title?.trim() || n.body?.trim() || n.images?.length)) : shelf === 'Images' ? all.filter(n => n.images?.length) : all.filter(n => n.kind === 'Voice')).sort((a, b) => (Number(!!b.thought) - Number(!!a.thought)) || b.updated - a.updated);
    if (shelf === 'Text') notes.unshift(today);
    if (front >= notes.length) front = 0;
    const more = circle('ellipsis', 'More options', () => menu(more, [['New note', 'square-pen', () => newNote('Text')], ['Record a voice note', 'mic', record], ['Today', 'sun', () => go({ page: 'today' })], ['Settings', 'settings', () => go({ settings: true })]]));
    const make = { Text: () => newNote('Text'), Images: async () => { const f = await pickFiles('image/*', true); if (f.length) { const n = add('Text'); await addPhotos(n.id, f); go({ note: n.id }); } }, Audios: record }[shelf];
    root.replaceChildren(h('header', { className: 'top' }, backButton(back), more), h('div', { className: 'canvas' },
      h('div', { className: 'hero' }, fade(50, (c, css) => set('Thought of the day', 239, 55.5, { tag: c === 'sharp' ? 'h1' : 'div', line: 84, className: c, css: css + `font-weight:500;letter-spacing:-.016em;padding:0 ${u(40)};`, ariaHidden: c === 'soft' ? 'true' : null }))),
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
  c.addEventListener('contextmenu', e => { e.preventDefault(); if (!shown[0].own) noteMenu(shown[0].id, { x: e.clientX, y: e.clientY }); });
  return h('div', { className: 'deck' }, cards.reverse());
}
const quoteOf = n => n.body.split('\n')[0];
function thoughtCard(n, active) {
  const lines = (n.body || '').split('\n').map(l => l.trim().replace(/^# /, '').replace(/\*\*/g, '')).filter(Boolean), text = n.title?.trim() ? lines : lines.slice(1);
  let lead = text[0] || '', rest = text.slice(1).join(' ');
  if (text.length === 1) { const m = lead.match(/^(.*?[.!?])\s+(.+)$/); if (m) [, lead, rest] = m; }
  // the app's own thought becomes a note of yours when you take the pencil to it
  const open = () => (n.own ? go({ note: add('Text', { title: quoteOf(n), body: n.body.split('\n').slice(1).join('\n') }).id }) : go({ note: n.id }));
  return h('article', { className: 'thoughtcard', tabIndex: active ? 0 : -1, onclick: open, onkeydown: e => { if (e.key === 'Enter') open(); } }, h('h3', {}, titleOf(n)), h('time', {}, longDate(n.updated)), lead && h('p', { className: 'lead' }, lead), rest && h('p', { className: 'rest' }, rest),
    n.images?.length > 0 && h('div', { className: 'two' }, n.images.slice(0, 2).map(i => photo(i))), h('span', { className: 'pen' }, icon('pencil', 20)));
}
