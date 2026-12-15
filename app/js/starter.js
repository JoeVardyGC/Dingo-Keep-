// What a new person finds on the desk: a list, the thought of the day, and a voice note to play.
/** Two seconds of a soft chime, as a WAV. */
function tone() {
  const rate = 8000, n = rate * 2, b = new DataView(new ArrayBuffer(44 + n * 2));
  const put = (at, s) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); put(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.sin(i / rate * 2 * Math.PI * 330) * 5000 * Math.exp(-i / rate * 2), true);
  return new Blob([b], { type: 'audio/wav' });
}
/** Fixed ids, so two devices opened at once never make them twice. */
export function starter(keep) {
  const now = Date.now(), base = { body: '', images: [], items: [], wave: [], duration: 0, pinned: false, folder: '', moved: 0 };
  const item = (id, text) => ({ id, text, done: false });
  return [
    { ...base, id: 'start-list', kind: 'List', title: 'Get started', items: [item('1', 'Choose a theme'), item('2', 'Change the wallpaper'), item('3', 'Record a voice note'), item('4', 'Scan a paper'), item('5', 'Combine two PDFs')], created: now, updated: now },
    { ...base, id: 'start-voice', kind: 'Voice', title: 'Tap to play', audio: keep(tone(), 'wav'), duration: 2000, wave: Array.from({ length: 48 }, (_, i) => 0.2 + 0.7 * Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.21))), created: now - 1, updated: now - 1 },
    { ...base, id: 'start-note', kind: 'Text', title: 'Thought of the day', body: 'Every day is a fresh start. Embrace it with **hope and courage**, and let each moment inspire you to grow and shine **brighter** than before.', created: now - 2, updated: now - 2 },
  ];
}
