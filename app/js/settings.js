// Settings (ui/desk/SettingsScreen.kt): everything the phone app offers that a web page can do.
import { eraseAll, keepMedia, S, signIn, signOut, STATUS, sync, unsaved } from './store.js';
import { back as backButton, candy, count, dialog, h, icon, menu, pickFiles, prefs, presets, saveBlob, setPref, sheet, shrink, toast } from './ui.js';
import { back, go } from './nav.js';
import { canInstall, install } from './install.js';
import { CREATE, SHELVES, SHORTCUTS, shelvesInOrder } from './desk.js';
import { nameMe } from './pages.js';
import { lockOn, setLock } from './lock.js';
import { library } from './zip.js';
import { welcome } from './welcome.js';
import { forgetWords, knownWords } from './words.js';

const REPO = 'https://github.com/JoeVardyGC/Dingo-Keep-', VERSION = '1.0';
const SKINS = [['Aurora', 'Aurora'], ['Liquid', 'Liquid'], ['Opal', 'Opal'], ['Lagoon', 'Lagoon'], ['Ember', 'Ember'], ['Bloom', 'Bloom'], ['Meadow', 'Meadow'], ['Custom', 'Your picture']];
const NEWS = ['Back online, your changes go to your Drive by themselves or at your first touch', 'Pick your colours when you first sign in', 'Installed, it opens straight to your notes, without internet too', 'A recycle bin: what you delete can be put back for 30 days', 'Files, with your recent and starred documents', 'PDF tools: combine, split, organise, crop, compress, fill and sign, read aloud', 'Paper scanner and QR codes', 'Find in a PDF, and night mode for reading', 'App lock, and a copy of your library as a ZIP', 'A new thought of the day, every day, on your home screen'];

export function settingsScreen() {
  const root = h('div', { className: 'page settings' });
  const row = (name, colour, label, act, { value, sub, on } = {}) => h('button', { className: 'row', onclick: act, role: on === undefined ? null : 'switch', ariaChecked: on === undefined ? null : String(on) }, h('i', { style: `--c:${colour}` }, icon(name, 19)), h('span', {}, label, sub && h('small', {}, sub)), value && h('em', {}, value), on === undefined ? icon('chevron-right', 18) : h('b', { className: 'switch' + (on ? ' on' : '') }));
  const flip = (name, colour, label, key, sub) => row(name, colour, label, () => change({ [key]: !prefs[key] }), { on: prefs[key], sub });
  const choose = (label, options, key) => h('div', { className: 'choice' }, h('h3', {}, label), h('div', { className: 'segments', role: 'radiogroup', ariaLabel: label }, options.map(([v, t]) => h('button', { role: 'radio', ariaChecked: String(prefs[key] === v), className: prefs[key] === v ? 'on' : '', onclick: () => change({ [key]: v }) }, t))));
  const link = (name, colour, label, href) => h('a', { className: 'row', href, target: '_blank', rel: 'noopener' }, h('i', { style: `--c:${colour}` }, icon(name, 19)), h('span', {}, label), icon('external-link', 18));
  const change = fields => { setPref(fields); draw(); dispatchEvent(new Event('home')); };
  const pick = (at, options, key) => menu(at, options.map(([v, t]) => [t, '', () => change({ [key]: v }), { ticked: prefs[key] === v }]));
  const skins = () => h('div', { className: 'choice' }, h('h3', {}, 'Wallpaper'), h('div', { className: 'skins', role: 'radiogroup', ariaLabel: 'Wallpaper' }, SKINS.map(([v, t]) => h('button', { role: 'radio', ariaChecked: String(prefs.wallpaper === v), data: { skin: v }, onclick: () => (v === 'Custom' ? ownPicture() : change({ wallpaper: v })) }, h('i', {}, v === 'Custom' && icon('image-plus', 24)), t))));
  const ownPicture = async () => {
    const [f] = await pickFiles('image/*');
    if (!f) { if (prefs.picture) change({ wallpaper: 'Custom' }); return; }
    try {
      const b = new Uint8Array(await (await shrink(f, 1920, 0.8)).blob.arrayBuffer()); let s = '';
      for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      change({ picture: btoa(s), pictureName: keepMedia(new Blob([b], { type: 'image/jpeg' }), 'jpg'), wallpaper: 'Custom' });
    } catch { toast('Couldn’t use that picture'); }
  };

  // ---- home ----
  /** A list to switch on and off, and for the chips to put in order. */
  const arrange = (title, sub, list, offKey, orderKey) => {
    const box = h('div', {}), d = sheet(title, sub, box);
    const paint = () => {
      const items = list();
      box.replaceChildren(...items.map(([key, label, name], i) => {
        const on = !prefs[offKey].includes(key), shift = by => { const keys = items.map(x => x[0]); keys.splice(i + by, 0, ...keys.splice(i, 1)); change({ [orderKey]: keys }); paint(); };
        return h('div', { className: 'arrange' }, h('button', { className: 'row', role: 'switch', ariaChecked: String(on), onclick: () => { change({ [offKey]: on ? [...prefs[offKey], key] : prefs[offKey].filter(k => k !== key) }); paint(); } }, name && h('i', { style: `--c:${candy.Sky}` }, icon(name, 19)), h('span', {}, label), h('b', { className: 'switch' + (on ? ' on' : '') })),
          orderKey && h('button', { className: 'more', ariaLabel: `Move ${label} up`, disabled: !i, onclick: () => shift(-1) }, icon('chevron-up', 20)), orderKey && h('button', { className: 'more', ariaLabel: `Move ${label} down`, disabled: i === items.length - 1, onclick: () => shift(1) }, icon('chevron-down', 20)));
      }));
    };
    paint(); return d;
  };

  // ---- reading ----
  const voices = () => [...new Map((window.speechSynthesis?.getVoices() || []).map(v => [v.lang, v])).keys()].sort();
  const langName = code => { try { return new Intl.DisplayNames([navigator.language], { type: 'language' }).of(code); } catch { return code; } };
  const voiceLang = () => {
    const all = voices();
    if (!all.length) return toast('Read aloud needs a voice installed on this device.');
    const d = sheet('Read aloud language', 'The language used when reading documents aloud', [['', 'This device’s own'], ...all.map(v => [v, langName(v)])].map(([v, t]) => h('button', { className: 'row', onclick: () => { change({ voiceLang: v }); d.close(); } }, h('span', {}, t), prefs.voiceLang === v && icon('check', 18))));
  };
  const shortcuts = () => sheet('Keyboard shortcuts', 'With a keyboard connected', [['N', 'New note, on your home screen'], ['Ctrl + K', 'Search, on your home screen'], ['Esc', 'Back'], ['N or Page Down', 'Next page of a PDF'], ['P or Page Up', 'Previous page'], ['Ctrl + F', 'Find in a PDF'], ['Ctrl and + or −', 'Zoom a PDF']].map(([k, t]) => h('div', { className: 'row' }, h('span', {}, t), h('kbd', {}, k))));

  // ---- library ----
  const exporting = async () => {
    const line = h('p', {}, 'Collecting your notes and files…'), d = dialog({ title: 'Export library', name: 'file-archive', body: line, no: null }), hold = e => e.preventDefault();
    d.addEventListener('cancel', hold);
    try { const { zip, missing } = await library(t => { line.textContent = t; }); saveBlob(zip, `Dingo library ${new Date().toISOString().slice(0, 10)}.zip`); toast(missing ? `Saved to Downloads. ${count(missing, 'file', 'files')} couldn’t be fetched.` : 'Saved to Downloads'); } catch { toast('The library couldn’t be exported. Try again.'); }
    d.close();
  };
  const leave = () => dialog({ title: 'Sign out of Google?', name: 'cloud', danger: true, yes: 'Sign out', body: unsaved() ? 'Your latest changes haven’t reached Google Drive. Signing out now loses them.' : 'Everything stays in your Google Drive. Sign in again to open it.', go: signOut });
  const erase = () => {
    if (!S.drive) return toast('Connect and sync first, then delete everything.');
    const word = h('input', { placeholder: 'DELETE', ariaLabel: 'Type DELETE to confirm', autocomplete: 'off' });
    dialog({ title: 'Delete everything?', name: 'trash-2', danger: true, yes: 'Delete everything', body: h('div', {}, h('p', {}, 'Every note, recording, picture and file in Dingo, and the recycle bin, is deleted from your Google Drive and from all your devices. This can’t be undone. Type DELETE to go on.'), h('div', { className: 'field' }, word)), go: () => {
      if (word.value.trim().toUpperCase() !== 'DELETE') { word.focus(); return false; }
      eraseAll().catch(() => toast('Some of it couldn’t be deleted. Check your connection and try again.'));
    } });
  };

  const draw = () => {
    const at = root.scrollTop, section = (title, ...kids) => [h('h2', {}, title), h('section', { className: 'panel' }, ...kids)], self = fn => e => fn(e.currentTarget);
    root.replaceChildren(h('div', { className: 'sheetof' }, h('header', { className: 'top' }, backButton(back)), h('h1', { className: 'title' }, 'Settings'),
      ...section('Look & feel', choose('App appearance', [[false, 'Liquid Glass'], [true, 'Clean']], 'clean'), choose('Theme', [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], 'theme'), !prefs.clean && skins(), !prefs.clean && choose('Glass', presets.map(p => [p, p]), 'glass'),
        flip('type', candy.Grape, 'System font', 'systemFont', 'Use this device’s font instead of Outfit'), flip('a-arrow-up', candy.Tangerine, 'Toolbar labels', 'labels', 'Name each tool under its icon in the bars'),
        flip('contrast', candy.Sky, 'Reduce transparency', 'solid', 'Glass and floating bars go solid, nothing shows through'), navigator.vibrate && flip('smartphone', candy.Mint, 'Haptic feedback', 'haptics', 'A light tap under your finger, on phones that can')),
      ...section('Home', row('layout-grid', candy.Sky, 'Home categories', () => arrange('Home categories', 'Choose which ones your home screen shows, and their order. Turn them all off for a simpler home.', () => shelvesInOrder().map(k => [k, SHELVES[k][0]]), 'shelvesOff', 'shelves'), { value: `${Object.keys(SHELVES).length - prefs.shelvesOff.length} on` }),
        row('plus', candy.Grape, 'Customise the + menu', () => arrange('The + menu', 'Choose what it offers', () => CREATE().map(([label, name]) => [label, label, name]), 'createOff')), row('mic', candy.Tomato, 'Home shortcut', self(at2 => pick(at2, Object.entries(SHORTCUTS).map(([k, [label]]) => [k, label]), 'shortcut')), { value: SHORTCUTS[prefs.shortcut]?.[0], sub: 'The button beside +' }),
        flip('sparkles', candy.Tangerine, 'Thought of the day', 'thought', 'A new one every day on your home screen')),
      ...section('Personalization', row('user-round', candy.Tangerine, 'Your name', nameMe, { value: prefs.name, sub: 'Shown above Today’s greeting' }),
        row('lock', candy.Grape, 'App lock', async () => { await setLock(!lockOn()); draw(); }, { on: lockOn(), sub: 'Ask for your fingerprint, face or device PIN when Dingo opens on this device' })),
      ...section('Reading', row('headphones', candy.Sky, 'Read aloud language', voiceLang, { value: prefs.voiceLang ? langName(prefs.voiceLang) : 'Automatic' }), choose('Reading speed', [[0.75, 'Slow'], [1, 'Normal'], [1.25, 'Fast'], [1.6, 'Faster']], 'voiceRate'),
        flip('moon', candy.Grape, 'Always open PDFs in night mode', 'night', 'Dark pages, light words'), flip('sun', candy.Tangerine, 'Keep the screen on', 'awake', 'While a file is open'), flip('search', candy.Mint, 'Show the number of search results', 'findCount', 'Such as 3 of 12, when you find in a PDF'), row('layout-grid', candy.Sky, 'Keyboard shortcuts', shortcuts)),
      ...section('Forms', flip('pen-line', candy.Mint, 'Offer words you used before', 'suggest', 'When adding text in Fill & Sign. Kept on this device only'), knownWords().length > 0 && row('brush-cleaning', candy.Tomato, 'Clear suggestions', () => { forgetWords(); draw(); toast('Suggestions cleared'); })),
      ...section('Google Drive', h('div', { className: 'row' }, h('i', { style: `--c:${candy.Sky}` }, icon('cloud', 19)), h('span', {}, 'Signed in as'), h('em', {}, S.account)),
        S.status === 'signin' ? row('cloud', candy.Tomato, STATUS.signin, signIn) : row('cloud-upload', candy.Mint, 'Sync now', () => sync(), { value: S.status === 'saved' ? 'Saved' : STATUS[S.status] }),
        h('p', {}, 'Notes, lists, voice memos, mind maps, files, folders and their pictures are kept in a hidden folder of your Google Drive that only Dingo can read.'),
        row('file-archive', candy.Tangerine, 'Export library', exporting, { sub: 'Your notes, pictures, recordings and files as a ZIP. Locked notes are left out.' }), row('trash-2', candy.Grape, 'Recycle bin', () => go({ page: 'bin', settings: false }), { value: S.lib.bin.length ? String(S.lib.bin.length) : '', sub: 'What you deleted in the last 30 days' }), row('x', candy.Tomato, 'Sign out', leave), row('trash-2', candy.Tomato, 'Delete everything', erase, { sub: 'From your Google Drive and all your devices' })),
      ...section('About', row('sparkles', candy.Sky, 'What’s new', () => sheet('What’s new', `Dingo ${VERSION}`, NEWS.map(n => h('div', { className: 'row' }, h('i', { style: `--c:${candy.Mint}` }, icon('check', 18)), h('span', {}, n))))), canInstall() && row('smartphone', candy.Sky, 'Install Dingo on this device', install), row('smartphone', candy.Grape, 'Show the welcome again', () => welcome()),
        link('message-square', candy.Tomato, 'Report a problem or ask for a feature', REPO + '/issues'), link('code-xml', candy.Grape, 'Source code', REPO), link('code-xml', candy.Tangerine, 'Artefact, the app it’s based on', 'https://github.com/ArtefactApp/Artefact'), link('scroll-text', candy.Mint, 'Credits and licences', 'licences.html'), link('lock', candy.Sky, 'Privacy policy', '../privacy.html')),
      h('p', { className: 'credits' }, 'Built with friends: Artefact by Chethan616, PdfCraft for Android by the ArtCraft Team, storytold’s PdfCraft, WordCraft, DeckCraft, GridCraft and LightCraft, Kyant0’s liquid glass, Jakub Antalik’s bots, Lucide icons, Mozilla’s PDF.js, pdf-lib, jsQR and qrcode-generator. Dingo is not made or endorsed by the Artefact team.'),
      h('p', { className: 'credits' }, `Dingo ${VERSION}. Developed by Musah Abubakar Sadik - Joe Vardy under Techloom Ghana. © 2026. Open source under the MIT licence.`)));
    root.scrollTop = at;
  };
  root.refresh = draw; draw();
  return root;
}
