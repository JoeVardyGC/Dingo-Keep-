// Where the app is. Each place is an entry in the browser's history, so Back works as on the phone.
export let nav = { page: 'desk', shelf: 'All', folder: '', note: null, map: null, photo: null, file: null, tool: null, settings: false, depth: 0 };
let draw = () => {};
export const onMove = fn => { draw = fn; };
const to = (next, how) => { const was = nav; nav = next; history[how](nav, ''); draw(was); };
/** A step in: Back undoes it. */
export const go = fields => to({ ...nav, ...fields, depth: nav.depth + 1 }, 'pushState');
/** The same place, showing something else. */
export const swap = fields => to({ ...nav, ...fields }, 'replaceState');
export function back() { if (nav.depth > 0) history.back(); else swap({ page: 'desk', folder: '', note: null, map: null, photo: null, file: null, tool: null, settings: false }); }
addEventListener('popstate', e => { const was = nav; nav = e.state?.page ? e.state : { ...nav, page: 'desk', folder: '', note: null, map: null, photo: null, file: null, tool: null, settings: false, depth: 0 }; draw(was); });
history.replaceState(nav, '');
