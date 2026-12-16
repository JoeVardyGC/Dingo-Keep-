// A note, open: a page of its own with its tools in glass at the foot (ui/notes/NoteEditor.kt).
import { locked, note, patch, tick, uid } from './store.js';
import { $, back as backButton, circle, faceOf, h, icon, lens, longDate, menu, photo, pickFiles, saveAs, saveBlob, titleOf, toast } from './ui.js';
import { back, go } from './nav.js';
import { addPhotos, dropNote, pickFolder } from './desk.js';
import { mapEditor } from './mapeditor.js';
import { extras } from './keep.js';
import { joined, listen } from './dictate.js';
import { url, whyNot } from './store.js';

const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
export const growAll = root => root.querySelectorAll('textarea').forEach(grow);
const top = (id, more) => h('header', { className: 'top' }, backButton(back), more);
const tool = (name, label, act, first) => h('button', { className: first ? 'tool first' : 'tool', ariaLabel: label, title: label, onpointerdown: e => e.preventDefault(), onclick: act }, icon(name, 22));
const page = (...kids) => h('div', { className: 'page editor' }, h('div', { className: 'sheetof' }, kids));

export function noteScreen(id) {
  const n = note(id);
  if (locked(n)) return page(top(id, circle('ellipsis', 'More options', e => menu(e.currentTarget, [['Delete', 'trash-2', () => dropNote(id), { danger: true }]]))),
    h('h1', { className: 'name' }, faceOf(n)), h('p', { className: 'when' }, longDate(n.updated)), h('p', { className: 'lockrow' }, icon('lock', 20), 'This note is locked. Unlock it on your phone to read or edit it here.'));
  if (n.kind === 'Map') return mapEditor(id);
  const list = n.kind === 'List', when = h('p', { className: 'when' }, longDate(n.updated));
  const title = h('textarea', { className: 'name', rows: 1, value: n.title || '', placeholder: list ? 'List name' : 'Title', ariaLabel: 'Title',
    oninput: e => { grow(e.target); patch(id, { title: e.target.value.replace(/\n/g, ' ') }); when.textContent = longDate(note(id).updated); },
    onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); (list ? root.querySelector('.items textarea') : root.querySelector('textarea.body, .read'))?.focus(); } } });
  const body = list ? listBody(id) : textBody(id);
  const more = circle('ellipsis', 'More options', () => menu(more, [
    [note(id).pinned ? 'Unpin' : 'Pin to the top', 'pin', () => { patch(id, { pinned: !note(id).pinned }); toast(note(id).pinned ? 'Pinned to the top' : 'Unpinned'); }],
    ['Move to folder', 'folder-open', () => pickFolder(id, more)], ...extras(id), ['Share', 'share-2', () => share(id)], ['Delete', 'trash-2', () => dropNote(id), { danger: true }]]));
  const pics = h('div', { className: 'pics' }), drawPics = () => {
    pics.replaceChildren(...(note(id)?.images || []).map(name => h('figure', {}, h('button', { className: 'open', ariaLabel: 'Edit picture', onclick: () => go({ photo: name }) }, photo(name, 'Picture in this note')),
      h('button', { className: 'off', ariaLabel: 'Remove picture', onclick: () => { patch(id, { images: note(id).images.filter(x => x !== name) }); drawPics(); } }, icon('x', 15)))));
  };
  drawPics();
  const put = async camera => { await addPhotos(id, await pickFiles('image/*', !camera, camera ? 'environment' : undefined)); drawPics(); };
  const boldBtn = !list && tool('bold', 'Bold', () => body.bold());
  const headBtn = !list && tool('heading', 'Heading', () => body.head());
  if (!list) body.onState?.(({ bold, head }) => { boldBtn.classList.toggle('on', bold); boldBtn.ariaPressed = String(bold); headBtn.classList.toggle('on', head); headBtn.ariaPressed = String(head); });
  const tools = list ? [tool('plus', 'Add an item', () => body.add(), true), tool('brush-cleaning', 'Clear ticked items', () => body.clear())]
    : [boldBtn, headBtn, tool('list-tree', 'Mind map', () => go({ map: 'of' }))];
  const root = page(top(id, more), title, when, body.root, pics);
  root.append(h('div', { className: 'tools' }, lens(h('div', { className: 'dock glass' }, tools, tool('mic', 'Speak to type', () => listen(root, body.say)), tool('camera', 'Take a photo', () => put(true)), tool('image-plus', 'Add a photo', () => put(false))))));
  return root;
}
/** Typed as plain text; read back with its bold, its headings and its links. */
function textBody(id) {
  const area = h('textarea', { className: 'body', value: note(id).body || '', placeholder: 'Tap here to continue…', ariaLabel: 'Note', oninput: e => { grow(e.target); patch(id, { body: e.target.value }); }, onblur: () => setTimeout(() => { if (document.activeElement !== area) read(); }) });
  const face = h('div', { className: 'body read', tabIndex: 0, onfocus: () => { if (!pressed) write(area.value.length); } });
  const root = h('div', { className: 'writing' }, face, area);
  let pressed = false, tellState = () => {};
  const syncState = () => {
    if (area.hidden) return tellState({ bold: false, head: false });
    const a = area.selectionStart, b = area.selectionEnd, s = area.value, lineStart = a ? s.lastIndexOf('\n', a - 1) + 1 : 0;
    const isBold = a >= 2 && s.slice(a - 2, a) === '**' && s.slice(b, b + 2) === '**';
    const isHead = s.startsWith('# ', lineStart);
    tellState({ bold: isBold, head: isHead });
  };
  area.addEventListener('keyup', syncState); area.addEventListener('mouseup', syncState); area.addEventListener('select', syncState); area.addEventListener('focus', syncState);
  area.addEventListener('blur', () => tellState({ bold: false, head: false }));
  const faint = t => h('i', { className: 'mk' }, t);
  const inline = t => t.split(/(\*\*.+?\*\*|https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/).map(p => (/^\*\*.+\*\*$/.test(p) ? [faint('**'), h('b', {}, p.slice(2, -2)), faint('**')] : /^https?:\/\//.test(p) ? h('a', { href: p, target: '_blank', rel: 'noopener noreferrer' }, p) : p));
  const read = () => {
    const v = area.value;
    face.replaceChildren(...(v ? v.split('\n').map(l => h('div', { className: l.startsWith('# ') ? 'hd' : '' }, l.startsWith('# ') ? [faint('# '), inline(l.slice(2))] : l ? inline(l) : h('br'))) : [h('span', { className: 'hint' }, 'Tap here to continue…')]));
    face.hidden = false; area.hidden = true;
  };
  const write = (a, b = a) => { face.hidden = true; area.hidden = false; grow(area); area.focus({ preventScroll: true }); area.setSelectionRange(a, b); };
  // the words stand where they will be typed, so a click lands on the very letter
  const at = (node, offset) => {
    if (!face.contains(node) || node === face) return area.value.length;
    let pos = 0;
    for (const line of face.children) {
      if (line.contains(node)) { const w = document.createTreeWalker(line, NodeFilter.SHOW_TEXT); for (let t; (t = w.nextNode());) { if (t === node) return pos + offset; pos += t.length; } return pos; }
      pos += line.textContent.length + 1;
    }
    return pos;
  };
  face.addEventListener('pointerdown', () => { pressed = true; });
  face.addEventListener('click', e => {
    pressed = false;
    if (e.target.closest('a')) return;
    const c = document.caretPositionFromPoint?.(e.clientX, e.clientY), r = !c && document.caretRangeFromPoint?.(e.clientX, e.clientY), s = getSelection();
    if (s && !s.isCollapsed && face.contains(s.anchorNode)) { const [a, b] = [at(s.anchorNode, s.anchorOffset), at(s.focusNode, s.focusOffset)].sort((x, y) => x - y); return write(a, b); }
    write(c ? at(c.offsetNode, c.offset) : r ? at(r.startContainer, r.startOffset) : area.value.length);
  });
  const put = (value, a, b) => { area.value = value; write(a, b); patch(id, { body: value }); syncState(); };
  const ready = () => { if (area.hidden) write(area.value.length); };
  const bold = () => {
    ready();
    const a = area.selectionStart, b = area.selectionEnd, s = area.value;
    if (a >= 2 && s.slice(a - 2, a) === '**' && s.slice(b, b + 2) === '**') return put(s.slice(0, a - 2) + s.slice(a, b) + s.slice(b + 2), a - 2, b - 2);
    put(s.slice(0, a) + '**' + s.slice(a, b) + '**' + s.slice(b), a + 2, b + 2);
  };
  const head = () => {
    ready();
    const a = area.selectionStart, s = area.value, i = a ? s.lastIndexOf('\n', a - 1) + 1 : 0, on = s.startsWith('# ', i), p = Math.max(i, a + (on ? -2 : 2));
    put(s.slice(0, i) + (on ? s.slice(i + 2) : '# ' + s.slice(i)), p, p);
  };
  area.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); bold(); } });
  const say = t => {
    const away = area.hidden, a = away ? area.value.length : area.selectionStart, b = away ? a : area.selectionEnd, s = area.value, add = joined(s.slice(0, a), t), value = s.slice(0, a) + add + s.slice(b);
    if (!away) return put(value, a + add.length);
    area.value = value; patch(id, { body: value }); read();
  };
  read();
  return { root, bold, head, say, onState: fn => { tellState = fn; syncState(); } };
}
function listBody(id) {
  const root = h('div', {}), all = () => note(id).items || [], set = items => patch(id, { items });
  let opened = false;
  const insert = at => { const i = { id: uid(), text: '', done: false }; set([...all().slice(0, at), i, ...all().slice(at)]); draw(i.id); };
  const done = i => h('small', { className: 'donetime' }, i.completedAt ? 'Completed ' + longDate(i.completedAt) : 'Completion time unavailable');
  const row = i => {
    const t = h('textarea', { rows: 1, value: i.text, ariaLabel: 'Item', data: { id: i.id },
      oninput: e => { e.target.value = e.target.value.replace(/\n/g, ' '); grow(e.target); set(all().map(x => (x.id === i.id ? { ...x, text: e.target.value } : x))); },
      onkeydown: e => {
        const at = all().findIndex(x => x.id === i.id);
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); insert(at + 1); }
        else if (e.key === 'Backspace' && !e.target.value && all().length > 1) { e.preventDefault(); set(all().filter(x => x.id !== i.id)); draw(all()[Math.max(0, at - 1)].id); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const b = root.querySelectorAll('.items textarea')[at + (e.key === 'ArrowDown' ? 1 : -1)]; if (b) { e.preventDefault(); b.focus(); } }
      } });
    return [h('li', { className: i.done ? 'done' : '' }, h('button', { className: 'tick', role: 'checkbox', ariaChecked: String(i.done), ariaLabel: i.text || 'Item', onclick: () => { tick(id, i.id); draw(); } }, h('i', {}, icon('check', 16))), t), i.done && done(i)];
  };
  const draw = focus => {
    const old = [...(note(id).archived || [])].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    root.replaceChildren(h('ul', { className: 'items' }, all().map(row)), h('button', { className: 'additem', onclick: () => insert(all().length) }, icon('plus', 24), 'Add an item'),
      ...(old.length ? [h('button', { className: 'archive', ariaExpanded: String(opened), onclick: () => { opened = !opened; draw(); } }, h('span', {}, `Archived (${old.length})`), icon(opened ? 'chevron-up' : 'chevron-down', 22)), ...(opened ? old.map(i => h('div', { className: 'old' }, i.text, done(i))) : [])] : []));
    root.querySelectorAll('textarea').forEach(grow);
    if (focus) root.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus();
  };
  const clear = () => {
    const x = note(id);
    if (!x.items.some(i => i.done)) return toast('Nothing is ticked yet.');
    const was = x.items, gone = new Set(was.filter(i => i.done).map(i => i.id));
    patch(id, { items: was.filter(i => !i.done), archived: [...was.filter(i => i.done), ...(x.archived || [])] }); draw();
    toast('Completed tasks archived', 'Undo', () => { const y = note(id); if (!y) return; patch(id, { items: [...was, ...y.items.filter(i => !was.some(w => w.id === i.id))], archived: y.archived.filter(i => !gone.has(i.id)) }); if (root.isConnected) draw(); });
  };
  draw();
  const say = t => {
    const text = joined('', t), last = all().at(-1);
    set(last && !last.text.trim() ? all().map(i => (i === last ? { ...i, text } : i)) : [...all(), { id: uid(), text, done: false }]); draw();
  };
  return { root, add: () => insert(all().length), clear, say };
}
export function plain(n) {
  const body = n.kind === 'List' ? (n.items || []).filter(i => i.text.trim()).map(i => (i.done ? '☑ ' : '☐ ') + i.text).join('\n') : (n.body || '').replace(/\*\*/g, '');
  return [n.title?.trim(), body].filter(Boolean).join('\n\n');
}
async function share(id) {
  const n = note(id), text = plain(n);
  if (navigator.share) { try { return await navigator.share({ title: titleOf(n), text }); } catch (e) { if (e.name === 'AbortError') return; } }
  saveBlob(new Blob([text], { type: 'text/plain' }), titleOf(n) + '.txt'); toast('Saved to Downloads as text');
}
export async function savePicture(name) { try { saveAs(await url(name), name); } catch (e) { toast(whyNot(e)); } }
export const focusNew = root => { const n = $('.editor .name'); if (n && !n.value && root.querySelector('.body')?.textContent.startsWith('Tap')) n.focus(); else if (n?.tagName === 'TEXTAREA' && !n.value) n.focus(); };
