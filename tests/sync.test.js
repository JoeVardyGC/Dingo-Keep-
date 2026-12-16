import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, emptyLibrary, encode, LIBRARY, mediaNames, merge, same, syncOnce } from '../app/js/sync.js';
import { Drive, MemoryDrive } from '../app/js/drive.js';

const note = (id, updated, more = {}) => ({ id, kind: 'Text', title: id, body: '', created: 1, updated, ...more });
const lib = (more = {}) => ({ ...emptyLibrary(), ...more });
const device = (l = emptyLibrary()) => { let s = l; return { get: () => s, set: v => { s = v; }, media: new Map() }; };
const ids = d => d.get().notes.map(n => n.id).sort();

test('the later edit wins, whichever side it is on', () => {
  const a = lib({ notes: [note('n', 5, { body: 'old' })] }), b = lib({ notes: [note('n', 9, { body: 'new' })] });
  assert.equal(merge(a, b).notes[0].body, 'new'); assert.equal(merge(b, a).notes[0].body, 'new');
});
test('a delete beats earlier edits, and a later edit beats the delete', () => {
  const gone = lib({ deletedNotes: { n: 7 } });
  assert.equal(merge(gone, lib({ notes: [note('n', 6)] })).notes.length, 0);
  assert.equal(merge(gone, lib({ notes: [note('n', 8)] })).notes.length, 1);
});
test('a move on one device and an edit on the other are both kept', () => {
  const f = [{ id: 'f', name: 'School', icon: '📁', created: 1 }];
  const moved = lib({ folders: f, notes: [note('n', 5, { folder: 'f', moved: 6 })] });
  const edited = lib({ folders: f, notes: [note('n', 9, { body: 'x', folder: '' })] });
  for (const m of [merge(moved, edited), merge(edited, moved)]) { assert.equal(m.notes[0].folder, 'f'); assert.equal(m.notes[0].body, 'x'); }
});
test('deleting a folder keeps its notes', () => {
  const a = lib({ folders: [{ id: 'f', name: 'F', created: 1 }], notes: [note('n', 2, { folder: 'f' })] });
  const m = merge(a, lib({ deletedFolders: { f: 3 } }));
  assert.equal(m.folders.length, 0); assert.equal(m.notes[0].folder, '');
});
test('two devices settle on the same notes, through creates, edits and deletes', async () => {
  const drive = new MemoryDrive(), phone = device(lib({ notes: [note('a', 1), note('b', 1)] })), web = device();
  await syncOnce(drive, phone); await syncOnce(drive, web);
  assert.deepEqual(ids(web), ['a', 'b']);
  web.set({ ...web.get(), notes: [note('a', 10, { body: 'web' }), note('c', 10)], deletedNotes: { b: 10 } });
  phone.set({ ...phone.get(), notes: [...phone.get().notes, note('d', 11)] });
  await syncOnce(drive, web); await syncOnce(drive, phone); await syncOnce(drive, web);
  assert.deepEqual(ids(phone), ['a', 'c', 'd']); assert.ok(same(phone.get(), web.get()));
});
test('a write that crosses another is merged, not lost', async () => {
  const drive = new MemoryDrive(), web = device(lib({ notes: [note('w', 1)] }));
  await syncOnce(drive, device(lib({ notes: [note('a', 1)] })));
  const list = drive.list.bind(drive); let calls = 0;
  drive.list = async () => {
    if (++calls === 2) { const f = [...drive.files.values()][0]; await drive.update(f.id, new Blob([encode(lib({ notes: [note('a', 1), note('p', 2)] }))])); }
    return list();
  };
  await syncOnce(drive, web);
  assert.deepEqual(decode(await drive.text('f1')).notes.map(n => n.id).sort(), ['a', 'p', 'w']);
});
test('two first backups made at once become one', async () => {
  const drive = new MemoryDrive();
  for (const id of ['a', 'b']) await drive.create(LIBRARY, new Blob([encode(lib({ notes: [note(id, 1)] }))]));
  const web = device(); await syncOnce(drive, web);
  assert.deepEqual(ids(web), ['a', 'b']); assert.equal((await drive.list()).length, 1);
});
test('nothing changed means nothing written', async () => {
  const drive = new MemoryDrive(), d = device(lib({ notes: [note('a', 1)] }));
  await syncOnce(drive, d); await syncOnce(drive, d);
  assert.equal((await drive.list())[0].version, 1);
});
test('a file that cannot be read is never written over', async () => {
  for (const bad of ['oops', '{"format":"artefact-cloud","version":99}', '{"format":"else"}']) {
    const drive = new MemoryDrive(); await drive.create(LIBRARY, new Blob([bad]));
    await assert.rejects(syncOnce(drive, device(lib({ notes: [note('a', 1)] }))));
    assert.equal(await drive.text('f1'), bad);
  }
});
test('photos go up before the note, and unused ones wait a day', async () => {
  const drive = new MemoryDrive(), d = device(lib({ notes: [note('a', 1, { images: ['p.jpg', '../x.jpg'] })] }));
  d.media.set('p.jpg', new Blob(['jpg']));
  await syncOnce(drive, d);
  assert.deepEqual((await drive.list()).map(f => f.name), ['media-p.jpg', LIBRARY]); assert.equal(d.media.size, 0);
  assert.deepEqual([...mediaNames(d.get())], ['p.jpg']);
  d.set({ ...d.get(), notes: [], deletedNotes: { a: 5 } });
  await syncOnce(drive, d); assert.equal((await drive.list()).length, 2);
  drive.files.get('f1').modifiedTime = '2020-01-01T00:00:00Z';
  await syncOnce(drive, d); assert.deepEqual((await drive.list()).map(f => f.name), [LIBRARY]);
});
test('Drive requests stay in the hidden folder and report refusals', async () => {
  const calls = [];
  const drive = new Drive('t', async (url, o) => { calls.push([url, o]); return url.includes('/bad') ? new Response('', { status: 401 }) : new Response('{"files":[]}'); });
  await drive.list(); await drive.create('x', new Blob(['hi'], { type: 'text/plain' })); await drive.update('a/b', new Blob(['y']));
  assert.match(calls[0][0], /spaces=appDataFolder/); assert.equal(calls[0][1].headers.Authorization, 'Bearer t');
  assert.match(await calls[1][1].body.text(), /"parents":\["appDataFolder"\]/); assert.match(calls[2][0], /a%2Fb/);
  await assert.rejects(drive.text('bad'), e => e.status === 401);
});

test('the look chosen last wins, and its picture is kept', () => {
  const a = { ...emptyLibrary(), look: { wallpaper: 'Ember', updated: 5 } }, b = { ...emptyLibrary(), look: { wallpaper: 'Custom', pictureName: 'p.jpg', updated: 9 } };
  assert.equal(merge(a, b).look.wallpaper, 'Custom'); assert.equal(merge(b, a).look.wallpaper, 'Custom');
  assert.equal(merge(a, emptyLibrary()).look.wallpaper, 'Ember');
  assert.ok(mediaNames(b).has('p.jpg')); assert.equal(decode(encode(a)).look.wallpaper, 'Ember');
  assert.equal('look' in merge(emptyLibrary(), emptyLibrary()), false);
});

test('files merge like notes, keep their bytes, and leave a deleted folder', () => {
  const f = (id, updated, more) => ({ id, name: id + '.pdf', media: id + '.pdf', updated, ...more });
  const a = { ...emptyLibrary(), files: [f('a', 5, { name: 'new.pdf', opened: 1 }), f('b', 2)] }, b = { ...emptyLibrary(), files: [f('a', 3, { opened: 9 }), f('c', 1, { folder: 'x' })], deletedFiles: { b: 2 }, deletedFolders: { x: 1 } };
  const m = merge(a, b);
  assert.deepEqual(m.files.map(x => x.id).sort(), ['a', 'c']);
  assert.equal(m.files.find(x => x.id === 'a').name, 'new.pdf'); assert.equal(m.files.find(x => x.id === 'a').opened, 9);
  assert.equal(m.files.find(x => x.id === 'c').folder, ''); assert.ok(mediaNames(m).has('a.pdf')); assert.deepEqual(decode(encode(m)).files.length, 2);
});
test('a big file goes up through an upload session, only to Google', async () => {
  const calls = [], go = place => new Drive('t', async (url, o) => { calls.push([url, o]); return new Response('{}', { headers: o.method === 'POST' ? { Location: place } : {} }); });
  await go('https://www.googleapis.com/upload/session').create('big', new Blob([new Uint8Array(5_000_001)]));
  assert.match(calls[0][0], /uploadType=resumable/); assert.equal(calls[1][1].method, 'PUT'); assert.equal(calls[1][1].body.size, 5_000_001);
  await assert.rejects(go('https://evil.example/x').create('big', new Blob([new Uint8Array(5_000_001)])));
});

test('the recycle bin follows a delete, a restore, emptying and 30 days', () => {
  const day = 86_400_000, now = 100 * day, n = note('n', 5, { images: ['p.jpg'] }), b = { id: 'n', type: 'note', at: now - day, item: n };
  const gone = lib({ deletedNotes: { n: now - day }, bin: [b] }), had = lib({ notes: [n] });
  for (const m of [merge(gone, had, now), merge(had, gone, now)]) { assert.equal(m.notes.length, 0); assert.equal(m.bin.length, 1); assert.ok(mediaNames(m).has('p.jpg')); }
  const back = merge(lib({ notes: [{ ...n, updated: now }], deletedNotes: { n: now - day } }), gone, now);
  assert.equal(back.notes.length, 1); assert.equal(back.bin.length, 0);
  assert.equal(merge(lib({ cleared: { n: now } }), gone, now).bin.length, 0);
  assert.equal(merge(gone, lib(), now + 30 * day).bin.length, 0);
  assert.equal(decode(encode(gone)).bin[0].item.id, 'n');
});
test('an old copy can’t bring back what was deleted everywhere', async () => {
  const drive = new MemoryDrive(), old = device(lib({ notes: [note('a', 5)], bin: [{ id: 'z', type: 'note', at: 6, item: note('z', 1) }], deletedNotes: { q: 4 } }));
  await syncOnce(drive, device({ ...emptyLibrary(), erased: 10 }));
  await syncOnce(drive, old);
  assert.equal(old.get().notes.length, 0); assert.equal(old.get().bin.length, 0); assert.equal(decode(await drive.text('f1')).notes.length, 0);
  // a device whose clock is behind can still make notes afterwards
  old.set({ ...old.get(), notes: [note('new', 7)] }); await syncOnce(drive, old);
  const other = device(); await syncOnce(drive, other); assert.deepEqual(ids(other), ['new']);
});
test('everything the app needs to open is kept for when there is no internet', async () => {
  const { readdir, readFile } = await import('node:fs/promises'), sw = await readFile(new URL('../app/sw.js', import.meta.url), 'utf8');
  const listed = sw.match(/const js = '([^']+)'/)[1].split(' ').sort(), there = (await readdir(new URL('../app/js', import.meta.url))).map(f => f.replace('.js', '')).sort();
  assert.deepEqual(listed, there);
});

test('labels, the archive and reminders travel with a note', () => {
  const a = lib({ notes: [note('n', 9, { labels: ['School'], filed: 8, remind: 99 })] }), m = merge(decode(encode(a)), lib({ notes: [note('n', 5)] }));
  assert.deepEqual([m.notes[0].labels, m.notes[0].filed, m.notes[0].remind], [['School'], 8, 99]);
});

test('habits merge per-day check-ins across devices and respect deletions', () => {
  const h1 = { id: 'h1', title: 'Run', logs: { '2026-12-15': 1 }, logAt: { '2026-12-15': 10 }, updated: 10 };
  const h2 = { id: 'h1', title: 'Run 5k', logs: { '2026-12-16': 1 }, logAt: { '2026-12-16': 20 }, updated: 20 };
  const merged = merge(decode(encode(lib({ habits: [h1] }))), lib({ habits: [h2] }));
  assert.equal(merged.habits.length, 1);
  assert.equal(merged.habits[0].title, 'Run 5k');
  assert.deepEqual(merged.habits[0].logs, { '2026-12-15': 1, '2026-12-16': 1 });
  const gone = merge(merged, lib({ deletedHabits: { h1: 30 } }));
  assert.equal(gone.habits.length, 0);
});

test('a library Drive has not changed is not downloaded again', async () => {
  const { syncOnce, emptyLibrary } = await import('../app/js/sync.js');
  const { MemoryDrive } = await import('../app/js/drive.js');
  const drive = new MemoryDrive();
  let reads = 0;
  const text = drive.text.bind(drive);
  drive.text = id => { reads++; return text(id); };
  let lib = emptyLibrary();
  lib.notes = [{ id: 'a', kind: 'Text', title: 'One', body: '', updated: 1, created: 1 }];
  const state = { get: () => lib, set: v => { lib = v; }, media: new Map() };
  await syncOnce(drive, state);
  await syncOnce(drive, state);
  const after = reads;
  await syncOnce(drive, state);
  assert.equal(reads, after);
  lib = { ...lib, notes: [{ ...lib.notes[0], title: 'Two', updated: 5 }] };
  await syncOnce(drive, state);
  const other = { get: () => emptyLibrary(), set: v => { other.lib = v; }, media: new Map() };
  await syncOnce(drive, other);
  assert.equal(other.lib.notes[0].title, 'Two');
});

test('when two devices change the same note, both versions are kept', () => {
  const base = { n: 5 };
  const phone = lib({ notes: [note('n', 9, { body: 'phone words' })] }), laptop = lib({ notes: [note('n', 8, { body: 'laptop words' })] });
  for (const m of [merge(phone, laptop, 0, base), merge(laptop, phone, 0, base)]) {
    assert.equal(m.notes.length, 2);
    const main = m.notes.find(n => n.id === 'n'), copy = m.notes.find(n => n.copyOf === 'n');
    assert.equal(main.body, 'phone words');
    assert.equal(copy.body, 'laptop words');
    assert.match(copy.title, /earlier edit/);
  }
});
test('an edit on one device only is not copied', () => {
  const base = { n: 5 };
  const edited = lib({ notes: [note('n', 9, { body: 'new' })] }), untouched = lib({ notes: [note('n', 5, { body: 'old' })] });
  for (const m of [merge(edited, untouched, 0, base), merge(untouched, edited, 0, base)]) { assert.equal(m.notes.length, 1); assert.equal(m.notes[0].body, 'new'); }
});
test('two edits that only move or pin a note are not copied', () => {
  const base = { n: 5 };
  const a = lib({ notes: [note('n', 9, { body: 'x', pinned: true })] }), b = lib({ notes: [note('n', 8, { body: 'x' })] });
  assert.equal(merge(a, b, 0, base).notes.length, 1);
});
test('a kept copy is made once, and stays gone once deleted', () => {
  const base = { n: 5 };
  const a = lib({ notes: [note('n', 9, { body: 'a' })] }), b = lib({ notes: [note('n', 8, { body: 'b' })] });
  const once = merge(a, b, 0, base), twice = merge(once, b, 0, base);
  assert.equal(twice.notes.length, 2);
  const copy = once.notes.find(n => n.copyOf);
  const gone = { ...once, notes: once.notes.filter(n => !n.copyOf), deletedNotes: { [copy.id]: copy.updated + 1 } };
  assert.equal(merge(gone, b, 0, base).notes.length, 1);
});
test('without a record of the last sync, the later edit wins as before', () => {
  const a = lib({ notes: [note('n', 9, { body: 'a' })] }), b = lib({ notes: [note('n', 8, { body: 'b' })] });
  assert.equal(merge(a, b).notes.length, 1);
});
test('phone and laptop editing one note offline: nothing is lost after both sync', async () => {
  const drive = new MemoryDrive();
  const keep = d => { let b = null; d.base = () => b; d.synced = l => { b = Object.fromEntries(l.notes.map(n => [n.id, n.updated])); }; return d; };
  const phone = keep(device(lib({ notes: [note('n', 1, { body: 'start' })] }))), laptop = keep(device());
  await syncOnce(drive, phone); await syncOnce(drive, laptop);
  phone.set({ ...phone.get(), notes: [note('n', 10, { body: 'from phone' })] });
  laptop.set({ ...laptop.get(), notes: [note('n', 11, { body: 'from laptop' })] });
  await syncOnce(drive, phone); await syncOnce(drive, laptop); await syncOnce(drive, phone);
  const bodies = d => d.get().notes.map(n => n.body).sort();
  assert.deepEqual(bodies(phone), ['from laptop', 'from phone']);
  assert.ok(same(phone.get(), laptop.get()));
  await syncOnce(drive, laptop); await syncOnce(drive, phone);
  assert.equal(phone.get().notes.length, 2);
});
