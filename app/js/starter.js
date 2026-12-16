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
const two = n => String(n).padStart(2, '0');
const keyAgo = (now, days) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
/** Starter habits for a brand-new desk or guest demo (fixed ids so sync never duplicates them). */
export function starterHabits(demo = false) {
  const now = new Date(), t = now.getTime();
  const makeLogs = pairs => {
    const logs = {}, logAt = {};
    for (const [ago, val] of pairs) { const k = keyAgo(now, ago); logs[k] = val; logAt[k] = t - ago * 3600_000; }
    return { logs, logAt };
  };
  if (!demo) {
    return [
      { id: 'start-habit-read', title: 'Daily Reading', kind: 'build', mode: 'count', target: 20, unit: 'min', repeat: 'daily', days: [0, 1, 2, 3, 4, 5, 6], chain: '', remindTime: '20:30', logs: {}, logAt: {}, created: t, updated: t },
      { id: 'start-habit-water', title: 'Drink Water', kind: 'build', mode: 'count', target: 8, unit: 'glasses', repeat: 'daily', days: [0, 1, 2, 3, 4, 5, 6], chain: '', remindTime: '', logs: {}, logAt: {}, created: t - 1, updated: t - 1 },
    ];
  }
  return [
    { id: 'demo-habit-walk', title: 'Morning Walk', kind: 'build', mode: 'tick', target: 1, unit: '', repeat: 'daily', days: [0, 1, 2, 3, 4, 5, 6], chain: 'Morning Routine', remindTime: '07:30', ...makeLogs([[0, 1], [1, 1], [2, 1], [3, 1], [5, 1], [6, 1]]), created: t, updated: t },
    { id: 'demo-habit-stretch', title: 'Stretch', kind: 'build', mode: 'tick', target: 1, unit: '', repeat: 'daily', days: [0, 1, 2, 3, 4, 5, 6], chain: 'Morning Routine', remindTime: '', ...makeLogs([[1, 1], [2, 1], [3, 1], [5, 1]]), created: t - 1, updated: t - 1 },
    { id: 'demo-habit-read', title: 'Daily Reading', kind: 'build', mode: 'count', target: 20, unit: 'min', repeat: 'daily', days: [0, 1, 2, 3, 4, 5, 6], chain: '', remindTime: '20:30', ...makeLogs([[0, 20], [1, 20], [2, 20], [4, 20], [5, 20]]), created: t - 2, updated: t - 2 },
    { id: 'demo-habit-water', title: 'Drink Water', kind: 'build', mode: 'count', target: 8, unit: 'glasses', repeat: 'daily', days: [0, 1, 2, 3, 4, 5, 6], chain: '', remindTime: '', ...makeLogs([[0, 6], [1, 8], [2, 8], [3, 8], [4, 8]]), created: t - 3, updated: t - 3 },
  ];
}
