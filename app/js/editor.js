// A note, open: a page of its own with its tools in glass at the foot (ui/notes/NoteEditor.kt).
import { add, blobOf, locked, note, patch, S, tick, uid } from './store.js';
import { $, back as backButton, candy, circle, dialog, faceOf, h, icon, lens, longDate, menu, photo, pickFiles, pill, saveAs, saveBlob, sheet, titleOf, toast } from './ui.js';
import { back, go } from './nav.js';
import { addPhotos, dropNote, noteTintOf, pickFolder, pickNoteTint } from './desk.js';
import { bare, openIt } from './files.js';
import { encryptPayload, isVaulted, lockNote, rememberedPass, rememberOpen, sealNote, unlockedPass, unlockedPayload, unlockNote } from './vault.js';
import { extras, labelNote, remindMe, whenDue } from './keep.js';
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
  if (isVaulted(n) && !unlockedPayload(id)) return vaultGate(id);
  const vaulted = isVaulted(n);
  const openData = vaulted ? unlockedPayload(id) : null;
  const openPass = vaulted ? unlockedPass(id) : '';
  const list = n.kind === 'List', when = h('p', { className: 'when' }, longDate(n.updated), vaulted && h('span', { className: 'e2ebadge' }, icon('lock', 13), 'E2E encrypted'));
  let sealTimer = 0, vaultDirty = false;
  const flushVault = (passOverride) => {
    clearTimeout(sealTimer); sealTimer = 0;
    if (!vaulted || !vaultDirty) return Promise.resolve();
    vaultDirty = false;
    const cur = note(id), pass = passOverride || openPass || unlockedPass(id);
    if (!cur || !isVaulted(cur) || !pass) return Promise.resolve();
    const snap = { body: openData.body || '', items: openData.items || [], archived: openData.archived || [] };
    return encryptPayload(snap, pass).then(vault => {
      if (!note(id)) return;
      patch(id, { vault, body: '', items: [], archived: [] });
      if (when.firstChild && note(id)) when.firstChild.textContent = longDate(note(id).updated);
    }).catch(() => toast('Couldn’t encrypt your changes.'));
  };
  const saveVault = nextFields => {
    Object.assign(openData, nextFields);
    vaultDirty = true;
    clearTimeout(sealTimer);
    sealTimer = setTimeout(() => { flushVault(); }, 280);
  };
  const writeFields = fields => {
    if (!vaulted) { patch(id, fields); if (when.firstChild && note(id)) when.firstChild.textContent = longDate(note(id).updated); return; }
    const { title: nextTitle, ...secret } = fields;
    if (nextTitle !== undefined) { patch(id, { title: nextTitle }); if (when.firstChild && note(id)) when.firstChild.textContent = longDate(note(id).updated); }
    if (Object.keys(secret).length) saveVault(secret);
  };
  const swapEditor = () => dispatchEvent(new CustomEvent('noteswap', { detail: id }));
  const encryptAction = () => {
    const cur = note(id);
    if (!cur) return;
    if (isVaulted(cur)) {
      dialog({ title: 'Remove E2E encryption?', name: 'lock-open', tint: candy.Tangerine, body: 'This note will be stored normally in your private Google Drive app folder.', yes: 'Decrypt note', go: () => {
        clearTimeout(sealTimer); vaultDirty = false;
        const d = unlockedPayload(id) || {};
        lockNote(id);
        patch(id, { body: d.body || '', items: d.items || [], archived: d.archived || [], vault: undefined });
        toast('Encryption removed');
        swapEditor();
      } });
      return;
    }
    const p1 = h('input', { type: 'password', placeholder: 'Vault passphrase', ariaLabel: 'Vault passphrase', value: rememberedPass(), autocomplete: 'new-password' });
    const p2 = h('input', { type: 'password', placeholder: 'Confirm passphrase', ariaLabel: 'Confirm passphrase', value: rememberedPass(), autocomplete: 'new-password' });
    dialog({ title: 'Encrypt this note (E2E)', name: 'lock', tint: candy.Grape, body: h('div', {}, h('p', {}, 'Encrypted on this device with AES-256-GCM before syncing to Google Drive. Keep your passphrase safe — it can’t be recovered.'), h('div', { className: 'field' }, p1), h('div', { className: 'field' }, p2)), yes: 'Encrypt', go: () => {
      if (p1.value.length < 8) { toast('Use at least 8 characters for your passphrase.'); p1.focus(); return false; }
      if (p1.value !== p2.value) { toast('Passphrases don’t match.'); p2.focus(); return false; }
      const pass = p1.value, snap = { body: cur.body || '', items: cur.items || [], archived: cur.archived || [] };
      sealNote(cur, pass).then(sealed => {
        rememberOpen(id, pass, snap);
        patch(id, sealed);
        toast('Encrypted with AES-256-GCM');
        swapEditor();
      }).catch(() => toast('Couldn’t encrypt this note.'));
    } });
  };
  const title = h('textarea', { className: 'name', rows: 1, value: n.title || '', placeholder: list ? 'List name' : 'Title', ariaLabel: 'Title',
    oninput: e => { grow(e.target); writeFields({ title: e.target.value.replace(/\n/g, ' ') }); },
    onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); (list ? root.querySelector('.items textarea') : root.querySelector('textarea.body, .read'))?.focus(); } } });
  const body = list ? listBody(id, openData, writeFields) : textBody(id, openData, writeFields);
  const more = circle('ellipsis', 'More options', () => menu(more, [
    !list && ['Link note or PDF', 'external-link', () => body.link?.()],
    !list && ['Mind map', 'list-tree', () => go({ map: 'of' })],
    !list && ['Card color', 'palette', () => pickNoteTint(id)],
    [vaulted ? 'Remove encryption' : 'Encrypt note (E2E)', vaulted ? 'lock-open' : 'lock', encryptAction],
    vaulted && ['Lock note now', 'lock', () => { const p = unlockedPass(id); flushVault(p).finally(() => { lockNote(id); back(); toast('Note locked'); }); }],
    [note(id).pinned ? 'Unpin' : 'Pin to the top', 'pin', () => { patch(id, { pinned: !note(id).pinned }); toast(note(id).pinned ? 'Pinned to the top' : 'Unpinned'); }],
    ['Move to folder', 'folder-open', () => pickFolder(id, more)], ...extras(id).filter(x => x[0] !== 'Labels'), ['Export as PDF', 'file-down', () => exportPdf(id, openData)], !vaulted && ['Share', 'share-2', () => share(id)], ['Delete', 'trash-2', () => dropNote(id), { danger: true }]]));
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
    : [boldBtn, headBtn];
  const meta = h('div', { className: 'note-meta' });
  const drawMeta = () => {
    const cur = note(id);
    if (!cur) return;
    meta.replaceChildren(
      ...(cur.remind > 0 ? [h('button', { type: 'button', className: 'due', onclick: () => remindMe(id) }, icon('bell', 13), whenDue(cur.remind))] : []),
      ...(cur.labels || []).map(l => h('button', { type: 'button', onclick: () => labelNote(id) }, icon('tag', 13), l)));
  };
  drawMeta();
  const links = backlinksOf(id);
  const sheetCard = h('div', { className: 'note-sheet glass' + (list ? ' list-sheet' : noteTintOf(n)) }, title, when, meta, body.root, pics, links);
  const onMeta = e => {
    if (!meta.isConnected) return removeEventListener('notemeta', onMeta);
    if (e.detail === id) {
      drawMeta();
      if (!list) sheetCard.className = 'note-sheet glass' + noteTintOf(note(id));
    }
  };
  addEventListener('notemeta', onMeta);
  const root = page(top(id, more), sheetCard);
  root.quit = () => { flushVault(); body.quit?.(); };
  root.append(h('div', { className: 'tools' }, lens(h('div', { className: 'dock glass' }, tools, tool('tag', 'Labels', () => labelNote(id)), tool('mic', 'Speak to type', () => listen(root, body.say)), tool('camera', 'Take a photo', () => put(true)), tool('image-plus', 'Add a photo', () => put(false))))));
  return root;
}
function vaultGate(id) {
  const n = note(id), box = h('input', { type: 'password', placeholder: 'Enter vault passphrase', ariaLabel: 'Vault passphrase', value: '', autocomplete: 'off' });
  const err = h('p', { className: 'vault-err' });
  const unlock = async e => {
    e?.preventDefault();
    if (!box.value) { box.focus(); return; }
    const cur = note(id);
    if (!cur) return;
    try {
      await unlockNote(cur, box.value);
      dispatchEvent(new CustomEvent('noteswap', { detail: id }));
    } catch { err.textContent = 'Wrong passphrase. Try again.'; box.select(); }
  };
  const root = page(
    top(id, circle('ellipsis', 'More options', e => menu(e.currentTarget, [['Delete', 'trash-2', () => dropNote(id), { danger: true }]]))),
    h('h1', { className: 'name' }, faceOf(n)),
    h('p', { className: 'when' }, longDate(n.updated)),
    h('form', { className: 'vault-gate glass', onsubmit: unlock },
      h('span', { className: 'keyhole' }, icon('lock', 28)),
      h('h2', {}, 'End-to-end encrypted'),
      h('p', {}, 'This note is encrypted on your device with AES-256-GCM before syncing to Google Drive.'),
      h('div', { className: 'field' }, box),
      err,
      h('button', { type: 'submit', className: 'pill vivid', style: `--tint:${candy.Sky}` }, icon('lock-open', 18), 'Unlock note')));
  setTimeout(() => box.focus(), 60);
  return root;
}
/** Typed as plain text; read back with its bold, its headings and its links. */
function textBody(id, openData, writeFields) {
  const saveBody = value => writeFields({ body: value });
  const area = h('textarea', { className: 'body', value: (openData ? openData.body : note(id).body) || '', placeholder: 'Tap here to continue…', ariaLabel: 'Note', oninput: e => { grow(e.target); saveBody(e.target.value); }, onblur: () => setTimeout(() => { if (document.activeElement !== area) read(); }) });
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
  const followLink = target => {
    const q = target.trim().toLowerCase();
    const matchNote = S.lib.notes.find(x => x.id !== id && !x.filed && ((x.title || '').trim().toLowerCase() === q || faceOf(x).toLowerCase() === q));
    if (matchNote) return go({ note: matchNote.id });
    const matchFile = S.lib.files.find(f => bare(f).toLowerCase() === q || f.name.toLowerCase() === q);
    if (matchFile) return openIt(matchFile);
    dialog({ title: `Create “${target.trim()}”?`, name: 'square-pen', tint: candy.Sky, body: 'No note or PDF with this title exists yet. Create a new linked note now?', yes: 'Create', go: () => { const made = add('Text', { title: target.trim(), folder: note(id)?.folder || '' }); go({ note: made.id }); } });
  };
  const inline = t => t.split(/(\*\*[^*\n]+?\*\*|\[\[[^\]\n]+\]\]|https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/).map(p => (
    /^\*\*.+\*\*$/.test(p) ? [faint('**'), h('b', {}, p.slice(2, -2)), faint('**')]
      : /^\[\[.+\]\]$/.test(p) ? h('button', { type: 'button', className: 'wikilink', onclick: e => { e.stopPropagation(); followLink(p.slice(2, -2)); } }, icon('external-link', 13), p.slice(2, -2))
        : /^https?:\/\//.test(p) ? h('a', { href: p, target: '_blank', rel: 'noopener noreferrer' }, p) : p
  ));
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
    if (e.target.closest('a, .wikilink')) return;
    const c = document.caretPositionFromPoint?.(e.clientX, e.clientY), r = !c && document.caretRangeFromPoint?.(e.clientX, e.clientY), s = getSelection();
    if (s && !s.isCollapsed && face.contains(s.anchorNode)) { const [a, b] = [at(s.anchorNode, s.anchorOffset), at(s.focusNode, s.focusOffset)].sort((x, y) => x - y); return write(a, b); }
    write(c ? at(c.offsetNode, c.offset) : r ? at(r.startContainer, r.startOffset) : area.value.length);
  });
  const put = (value, a, b) => { area.value = value; write(a, b); saveBody(value); syncState(); };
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
  const toRoman = n => {
    let x = n, out = '';
    for (const [v, s] of [[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']]) while (x >= v) { out += s; x -= v; }
    return out;
  };
  const fromRoman = str => {
    const vals = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 }, s = str.toLowerCase();
    let total = 0;
    for (let i = 0; i < s.length; i++) { const cur = vals[s[i]], nxt = vals[s[i + 1]] || 0; if (!cur) return 0; total += cur < nxt ? -cur : cur; }
    return toRoman(total) === s ? total : 0;
  };
  area.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); bold(); return; }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && area.selectionStart === area.selectionEnd) {
      const a = area.selectionStart, s = area.value, lineStart = a ? s.lastIndexOf('\n', a - 1) + 1 : 0;
      const before = s.slice(lineStart, a);
      const num = before.match(/^(\s*)(\d+)\.\s(.*)$/);
      const rom = !num && before.match(/^(\s*)([ivxlcdm]+|[IVXLCDM]+)\.\s(.*)$/);
      const romVal = rom && fromRoman(rom[2]);
      const alpha = !num && !romVal && before.match(/^(\s*)([a-yA-Y])\.\s(.*)$/);
      const bul = !num && !romVal && !alpha && before.match(/^(\s*)([-•*])\s(.*)$/);
      const hit = num || (romVal ? rom : null) || alpha || bul;
      if (hit) {
        e.preventDefault();
        const [, indent, token, rest] = hit;
        if (!rest.trim()) {
          put(s.slice(0, lineStart) + s.slice(a), lineStart, lineStart);
        } else {
          let nextTok;
          if (num) nextTok = `${Number(token) + 1}. `;
          else if (romVal) { const r = toRoman(romVal + 1); nextTok = `${token === token.toUpperCase() ? r.toUpperCase() : r}. `; }
          else if (alpha) nextTok = `${String.fromCharCode(token.charCodeAt(0) + 1)}. `;
          else nextTok = `${token} `;
          const next = `\n${indent}${nextTok}`;
          put(s.slice(0, a) + next + s.slice(a), a + next.length, a + next.length);
        }
      }
    }
  });
  const say = t => {
    const away = area.hidden, a = away ? area.value.length : area.selectionStart, b = away ? a : area.selectionEnd, s = area.value, add = joined(s.slice(0, a), t), value = s.slice(0, a) + add + s.slice(b);
    if (!away) return put(value, a + add.length);
    area.value = value; saveBody(value); read();
  };
  const link = () => {
    const otherNotes = S.lib.notes.filter(x => x.id !== id && !x.filed && !locked(x)).map(x => ({ label: faceOf(x), sub: x.kind === 'Map' ? 'Mind map' : x.kind === 'List' ? 'To-Do list' : 'Note', iconName: x.kind === 'Map' ? 'list-tree' : x.kind === 'List' ? 'list-checks' : 'square-pen', colour: x.kind === 'Map' ? candy.Grape : x.kind === 'List' ? candy.Mint : candy.Sky }));
    const otherFiles = S.lib.files.map(f => ({ label: bare(f), sub: 'File / PDF', iconName: 'file-text', colour: candy.Tangerine }));
    const allTargets = [...otherNotes, ...otherFiles];
    const insertLink = name => {
      const token = `[[${name}]]`, away = area.hidden, a = away ? area.value.length : area.selectionStart, b = away ? a : area.selectionEnd, s = area.value;
      const prefix = a > 0 && !/\s$/.test(s.slice(0, a)) ? ' ' : '';
      const value = s.slice(0, a) + prefix + token + s.slice(b);
      if (!away) put(value, a + prefix.length + token.length, a + prefix.length + token.length);
      else { area.value = value; saveBody(value); read(); }
    };
    const filterInput = h('input', { type: 'search', placeholder: 'Filter notes and PDFs…', ariaLabel: 'Filter notes and PDFs' });
    const listBox = h('div', {});
    const render = () => {
      const q = filterInput.value.trim().toLowerCase();
      const rows = allTargets.filter(x => !q || x.label.toLowerCase().includes(q));
      listBox.replaceChildren(...(rows.length ? rows.map(x => h('button', { className: 'row', onclick: () => { d.close(); insertLink(x.label); } }, h('i', { style: `--c:${x.colour}` }, icon(x.iconName, 18)), h('span', {}, x.label, h('small', {}, x.sub))))
        : [h('p', { className: 'aside' }, q ? `No match for “${filterInput.value.trim()}”. Type [[${filterInput.value.trim()}]] to link a new note.` : 'No other notes or PDFs yet.')]));
    };
    filterInput.addEventListener('input', render);
    render();
    const d = sheet('Link a note or PDF', 'Inserts a clickable [[cross-link]] into this note', [h('div', { className: 'field' }, filterInput), listBox]);
    filterInput.focus();
  };
  read();
  return { root, bold, head, say, link, onState: fn => { tellState = fn; syncState(); } };
}
function listBody(id, openData, writeFields) {
  const root = h('div', {}), all = () => (openData ? openData.items : note(id).items) || [], set = items => writeFields({ items });
  let opened = false;
  const insert = at => { const i = { id: uid(), text: '', done: false }; set([...all().slice(0, at), i, ...all().slice(at)]); draw(i.id); };
  const done = i => h('small', { className: 'donetime' }, i.completedAt ? 'Completed ' + longDate(i.completedAt) : 'Completion time unavailable');
  const two = n => String(n).padStart(2, '0');
  const toInput = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`; };
  const atHour = (days, hour) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.getTime(); };
  const formatDue = t => {
    const now = Date.now(), diff = now - t;
    if (diff > 0) {
      const mins = Math.floor(diff / 60000), hrs = Math.floor(diff / 3600000);
      if (mins < 60) return `Overdue · ${Math.max(1, mins)}m ago`;
      if (hrs < 24) return `Overdue · ${hrs}h ago`;
      return `Overdue · ${whenDue(t)}`;
    }
    return `Due · ${whenDue(t)}`;
  };
  const pickDue = item => {
    const evening = atHour(0, 18), in2h = Date.now() + 2 * 3600_000;
    const box = h('input', { type: 'datetime-local', ariaLabel: 'Deadline', value: toInput(item.due || (evening > Date.now() + 600_000 ? evening : atHour(1, 9))) });
    const quick = (label, t) => h('button', { className: 'chip', type: 'button', onclick: () => { box.value = toInput(t); } }, label);
    const saveDue = t => { set(all().map(x => (x.id === item.id ? { ...x, due: t || undefined } : x))); draw(); };
    const d = sheet('Task deadline', item.text.trim() || 'Set when this task is due', [
      h('div', { className: 'quick' }, quick('In 2 hours', in2h), evening > Date.now() + 600_000 && quick('Tonight 6 PM', evening), quick('Tomorrow 9 AM', atHour(1, 9)), quick('Next week', atHour(7, 9))),
      h('div', { className: 'field' }, box),
      h('div', { className: 'pair' },
        pill('Save deadline', () => { const t = new Date(box.value).getTime(); if (!t) return toast('Choose a valid date and time.'); saveDue(t); d.close(); toast('Deadline saved'); }, { tint: candy.Sky }),
        item.due && pill('Clear', () => { saveDue(0); d.close(); toast('Deadline cleared'); }))]);
  };
  const row = (i, idx, total) => {
    const isOverdue = !i.done && i.due > 0 && i.due < Date.now();
    const t = h('textarea', { rows: 1, value: i.text, ariaLabel: 'Item', data: { id: i.id },
      oninput: e => { e.target.value = e.target.value.replace(/\n/g, ' '); grow(e.target); set(all().map(x => (x.id === i.id ? { ...x, text: e.target.value } : x))); },
      onkeydown: e => {
        const at = all().findIndex(x => x.id === i.id);
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); insert(at + 1); }
        else if (e.key === 'Backspace' && !e.target.value && all().length > 1) { e.preventDefault(); set(all().filter(x => x.id !== i.id)); draw(all()[Math.max(0, at - 1)].id); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const b = root.querySelectorAll('.items textarea')[at + (e.key === 'ArrowDown' ? 1 : -1)]; if (b) { e.preventDefault(); b.focus(); } }
      } });
    const toggleItem = () => {
      if (!openData) { tick(id, i.id); draw(); return; }
      set(all().map(x => (x.id === i.id ? { ...x, done: !x.done, completedAt: x.done ? undefined : Date.now() } : x)));
      draw();
    };
    const dueChip = !i.done && i.due > 0 && h('button', { type: 'button', className: 'due-chip' + (isOverdue ? ' overdue' : ''), onclick: () => pickDue(i) }, icon('clock', 12), formatDue(i.due));
    const main = h('div', { className: 'item-main' }, t, dueChip || (i.done && done(i)));
    const dueBtn = !i.done && h('button', { type: 'button', className: 'due-btn' + (isOverdue ? ' overdue' : i.due > 0 ? ' set' : ''), ariaLabel: i.due > 0 ? 'Change deadline' : 'Set deadline', title: i.due > 0 ? 'Change deadline' : 'Set deadline', onclick: () => pickDue(i) }, icon('clock', 15));
    const li = h('li', { className: (i.done ? 'done' : '') + (isOverdue ? ' overdue' : ''), data: { itemId: i.id } },
      h('button', { className: 'tick', role: 'checkbox', ariaChecked: String(i.done), ariaLabel: (i.text || 'Item') + (isOverdue ? ' (Overdue)' : ''), onclick: toggleItem }, h('i', {}, icon('check', 16))),
      main, dueBtn);
    if (total > 1) {
      const handle = h('button', { type: 'button', className: 'drag', ariaLabel: 'Drag to reorder', title: 'Drag to reorder', onpointerdown: p => startDrag(p, li, i.id) }, icon('grip-vertical', 16));
      li.append(handle);
    }
    return li;
  };
  const startDrag = (p, li, itemId) => {
    if (p.button) return;
    p.preventDefault();
    const ul = li.closest('.items');
    if (!ul) return;
    const order = all().map(x => x.id);
    let moved = false;
    li.classList.add('dragging-row');
    p.currentTarget.setPointerCapture?.(p.pointerId);
    const onMove = m => {
      const rows = [...ul.querySelectorAll('li[data-item-id]')];
      const curIdx = rows.indexOf(li);
      for (let k = 0; k < rows.length; k++) {
        if (rows[k] === li) continue;
        const r = rows[k].getBoundingClientRect(), mid = r.top + r.height / 2;
        if ((k < curIdx && m.clientY < mid) || (k > curIdx && m.clientY > mid)) {
          const from = order.indexOf(itemId), to = order.indexOf(rows[k].dataset.itemId);
          if (from !== -1 && to !== -1 && from !== to) {
            order.splice(to, 0, ...order.splice(from, 1));
            moved = true;
            if (k < curIdx) ul.insertBefore(li, rows[k]);
            else ul.insertBefore(li, rows[k].nextSibling);
          }
          break;
        }
      }
    };
    const onUp = () => {
      li.classList.remove('dragging-row');
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp);
      removeEventListener('pointercancel', onUp);
      if (moved) {
        const byId = new Map(all().map(x => [x.id, x]));
        set(order.map(k => byId.get(k)).filter(Boolean));
        draw();
      }
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', onUp);
  };
  const draw = focus => {
    const items = all(), now = Date.now(), doneCount = items.filter(i => i.done).length;
    const overdueCount = items.filter(i => !i.done && i.due > 0 && i.due < now).length;
    const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;
    const progress = items.length > 0 && h('div', { className: 'list-progress', role: 'status' },
      h('b', {}, doneCount === items.length ? `All ${items.length} done` : `${doneCount} of ${items.length} done`),
      h('span', { className: 'list-track', ariaHidden: 'true' }, h('i', { style: `width:${pct}%` })),
      overdueCount > 0 && h('span', { className: 'overdue-pill' }, icon('clock', 12), `${overdueCount} overdue`));
    const old = [...((openData ? openData.archived : note(id).archived) || [])].sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    root.replaceChildren(...(progress ? [progress] : []), h('ul', { className: 'items' }, items.map((i, idx) => row(i, idx, items.length))), h('button', { className: 'additem', onclick: () => insert(all().length) }, icon('plus', 24), 'Add an item'),
      ...(old.length ? [h('button', { className: 'archive', ariaExpanded: String(opened), onclick: () => { opened = !opened; draw(); } }, h('span', {}, `Archived (${old.length})`), icon(opened ? 'chevron-up' : 'chevron-down', 22)), ...(opened ? old.map(i => h('div', { className: 'old' }, i.text, done(i))) : [])] : []));
    root.querySelectorAll('textarea').forEach(grow);
    if (focus) root.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus();
  };
  const dueWatcher = setInterval(() => {
    if (!root.isConnected) return clearInterval(dueWatcher);
    if (all().some(i => !i.done && i.due > 0) && !root.contains(document.activeElement?.closest('textarea'))) draw();
  }, 30_000);
  const clear = () => {
    const was = all(), prevArch = (openData ? openData.archived : note(id).archived) || [];
    if (!was.some(i => i.done)) return toast('Nothing is ticked yet.');
    const gone = new Set(was.filter(i => i.done).map(i => i.id));
    writeFields({ items: was.filter(i => !i.done), archived: [...was.filter(i => i.done), ...prevArch] }); draw();
    toast('Completed tasks archived', 'Undo', () => { const curItems = all(), curArch = (openData ? openData.archived : note(id)?.archived) || []; if (!note(id)) return; writeFields({ items: [...was, ...curItems.filter(i => !was.some(w => w.id === i.id))], archived: curArch.filter(i => !gone.has(i.id)) }); if (root.isConnected) draw(); });
  };
  draw();
  const say = t => {
    const text = joined('', t), last = all().at(-1);
    set(last && !last.text.trim() ? all().map(i => (i === last ? { ...i, text } : i)) : [...all(), { id: uid(), text, done: false }]); draw();
  };
  return { root, add: () => insert(all().length), clear, say, quit: () => clearInterval(dueWatcher) };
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
async function exportPdf(id, openData) {
  const n = note(id);
  if (!n) return;
  const heading = (n.title || '').trim() || titleOf(n);
  const metaParts = [longDate(n.updated), ...(n.labels || [])].filter(Boolean);
  const sections = [metaParts.join(' · ')];
  if (n.kind === 'List') {
    const items = (openData ? openData.items : n.items) || [];
    const active = items.filter(i => i.text?.trim()).map(i => {
      const box = i.done ? '[x]' : '[ ]';
      const due = !i.done && i.due > 0 ? ` (${i.due < Date.now() ? 'Overdue' : 'Due'}: ${whenDue(i.due)})` : '';
      return `${box} ${i.text.trim()}${due}`;
    });
    if (active.length) sections.push(active.join('\n'));
    const arch = (openData ? openData.archived : n.archived) || [];
    if (arch.length) sections.push('# Archived\n' + arch.filter(i => i.text?.trim()).map(i => `[x] ${i.text.trim()}`).join('\n'));
  } else {
    const raw = (openData ? openData.body : n.body) || '';
    const cleaned = raw.replace(/\[\[([^\]\n]+)\]\]/g, '$1').trim();
    if (cleaned) sections.push(cleaned);
  }
  toast('Creating PDF…');
  try {
    const { combine, textToPdf } = await import('./pdf.js');
    let pdfBlob = await textToPdf(heading, sections.filter(Boolean).join('\n\n'));
    const imgs = (n.images || []).length ? (await Promise.all(n.images.map(name => blobOf(name).catch(() => null)))).filter(Boolean) : [];
    if (imgs.length) pdfBlob = await combine([pdfBlob, ...imgs]);
    const safeName = heading.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Dingo note';
    saveBlob(pdfBlob, `${safeName}.pdf`);
    toast('Saved PDF to Downloads');
  } catch {
    toast('Couldn’t export this note as PDF.');
  }
}
export async function savePicture(name) { try { saveAs(await url(name), name); } catch (e) { toast(whyNot(e)); } }
function backlinksOf(id) {
  const n = note(id);
  const name = (n?.title || '').trim().toLowerCase();
  if (!name) return null;
  const needle = `[[${name}]]`;
  const hits = S.lib.notes.filter(x => x.id !== id && !x.filed && !locked(x) && (x.body || '').toLowerCase().includes(needle));
  if (!hits.length) return null;
  return h('section', { className: 'backlinks', ariaLabel: 'Linked from' },
    h('h2', {}, 'Linked from'),
    h('div', { className: 'backlink-list' }, hits.map(x => h('button', { type: 'button', className: 'wikilink', onclick: () => go({ note: x.id }) }, icon('external-link', 13), faceOf(x)))));
}
export const focusNew = root => { const n = $('.editor .name'); if (n && !n.value && root.querySelector('.body')?.textContent.startsWith('Tap')) n.focus(); else if (n?.tagName === 'TEXTAREA' && !n.value) n.focus(); };
