// What a new person finds on the desk: a list of things to try, and a voice note to play.
/** The welcome message, spoken by a computer voice: its length and the shape of its sound. */
const HELLO = { title: 'Welcome to Dingo', duration: 14180, wave: [0.42, 0.79, 0.58, 0.95, 0.39, 0.12, 0.12, 0.6, 0.8, 0.57, 0.7, 0.88, 0.31, 0.28, 0.63, 0.18, 0.18, 0.84, 0.76, 0.19, 0.14, 0.79, 0.68, 0.67, 1, 0.51, 0.18, 0.12, 0.12, 0.55, 0.72, 0.78, 0.72, 0.84, 0.86, 0.87, 0.74, 0.53, 0.13, 0.12, 0.12, 0.4, 0.7, 0.61, 0.46, 0.69, 0.64, 0.5] };
export const helloSound = () => fetch('assets/welcome.wav').then(r => (r.ok ? r.blob() : null)).catch(() => null);
/** What an unopened chime from the first version becomes. */
export const oldChime = n => n?.id === 'start-voice' && n.title === 'Tap to play' && n.duration === 2000;
export const spoken = (keep, sound) => ({ ...HELLO, audio: keep(sound, 'wav') });
/** Fixed ids, so two devices opened at once never make them twice. */
export function starter(keep, sound) {
  const now = Date.now(), base = { body: '', images: [], items: [], wave: [], duration: 0, pinned: false, folder: '', moved: 0 };
  const item = (id, text) => ({ id, text, done: false });
  return [
    { ...base, id: 'start-list', kind: 'List', title: 'Get started', items: [item('theme', 'Choose a theme'), item('wallpaper', 'Change the wallpaper'), item('name', 'Add your name'), item('thought', 'Read the thought of the day'), item('home', 'Arrange your home screen'), item('voice', 'Record a voice note'), item('map', 'Draw a mind map'), item('scan', 'Scan a paper')], created: now, updated: now },
    ...(sound ? [{ ...base, id: 'start-voice', kind: 'Voice', ...spoken(keep, sound), created: now - 1, updated: now - 1 }] : []),
  ];
}
