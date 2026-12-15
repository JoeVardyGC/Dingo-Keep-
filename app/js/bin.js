// The recycle bin: what was deleted in the last 30 days, to put back or delete for good.
import { clearBin, KEPT_DAYS, locked, restore, S } from './store.js';
import { back as backButton, candy, count, dialog, h, icon, pill, titleOf, toast } from './ui.js';
import { back } from './nav.js';

const KIND = { Text: ['square-pen', candy.Sky, 'Note'], List: ['list-checks', candy.Mint, 'List'], Voice: ['mic', candy.Grape, 'Voice note'], Map: ['list-tree', candy.Tangerine, 'Mind map'], file: ['files', candy.Tomato, 'File'] };
const nameOf = b => (b.type === 'file' ? b.item.name : locked(b) ? 'Locked note' : titleOf(b.item));
const left = b => count(Math.max(1, Math.ceil((b.at + KEPT_DAYS * 864e5 - Date.now()) / 864e5)), 'day left', 'days left');

export function binScreen() {
  const root = h('div', { className: 'page desktop files bin' });
  const putBack = b => { restore(b.id); toast(`“${nameOf(b)}” is back`); };
  const forGood = (list, title) => dialog({ title, name: 'trash-2', danger: true, yes: 'Delete for good', body: 'Gone from your Google Drive and all your devices. This can’t be undone.', go: () => clearBin(list.map(b => b.id)) });
  const row = b => {
    const [name, colour, kind] = KIND[b.type === 'file' ? 'file' : b.item.kind] || KIND.Text, label = nameOf(b);
    return h('div', { className: 'filerow' }, h('i', { className: 'kind', style: `--c:${colour}` }, icon(name, 19)), h('div', { className: 'open' }, h('b', {}, label), h('small', {}, `${kind}, ${left(b)}`)),
      h('button', { className: 'more', ariaLabel: `Put back ${label}`, title: 'Put back', onclick: () => putBack(b) }, icon('rotate-ccw', 20)), h('button', { className: 'more', ariaLabel: `Delete ${label} for good`, title: 'Delete for good', onclick: () => forGood([b], 'Delete this for good?') }, icon('trash-2', 20)));
  };
  const draw = () => {
    const list = [...S.lib.bin].sort((a, b) => b.at - a.at);
    root.replaceChildren(h('header', { className: 'top' }, backButton(back)), h('h1', { className: 'title pdfs' }, 'Recycle bin'),
      ...(list.length ? [h('p', { className: 'binnote' }, `Kept for ${KEPT_DAYS} days, then deleted for good.`), h('div', { className: 'panel' }, list.map(row)), h('div', { className: 'pair' }, pill('Empty the bin', () => forGood(list, 'Empty the recycle bin?'), { name: 'trash-2' }))]
        : [h('div', { className: 'empty' }, h('h2', {}, 'The bin is empty'), h('p', {}, `Deleted notes and files wait here for ${KEPT_DAYS} days.`))]));
  };
  root.refresh = draw; draw();
  return root;
}
