// Habits & Daily Journal: day-at-a-glance ring, 14-day momentum, chains, monthly heatmap & year in pixels.
import { add, addHabit, habit, logHabit, patchHabit, removeHabit, S } from './store.js';
import { back as backButton, candy, circle, dialog, h, icon, pill, prefs, saveBlob, sheet, toast } from './ui.js';
import { back, go } from './nav.js';
import { askToNotify } from './keep.js';
import { dayKey, habitCalendarFile, habitCalendarLink, isDoneOn, isSkippedOn, scheduledOn, SKIP, targetOf, valueOn, weekReport } from './remind.js';

export { dayKey, isDoneOn, isSkippedOn, scheduledOn, targetOf, valueOn };

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; };
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();


const repeatText = hb => {
  if (hb.repeat === 'weekdays') return 'Weekdays';
  if (hb.repeat === 'weekends') return 'Weekends';
  if (hb.repeat === 'custom' && hb.days?.length) return hb.days.map(i => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]).join(', ');
  return 'Every day';
};
const subtitleOf = hb => {
  const parts = [repeatText(hb)];
  if (hb.mode === 'count') parts.push(`${targetOf(hb)} ${hb.unit || 'times'}`);
  if (hb.kind === 'break') parts.push('resist');
  return parts.join(' · ');
};

function dayRate(habits, date) {
  const key = dayKey(date), due = habits.filter(x => scheduledOn(x, date) && !isSkippedOn(x, key));
  if (!due.length) return { done: 0, total: 0, pct: -1 };
  const done = due.filter(x => isDoneOn(x, key)).length;
  return { done, total: due.length, pct: done / due.length };
}

function streaks(habits, today = new Date()) {
  if (!habits.length) return { current: 0, best: 0 };
  let cur = 0, best = 0, run = 0;
  // check last 365 days
  const flags = [];
  for (let i = 364; i >= 0; i--) {
    const d = addDays(today, -i), r = dayRate(habits, d);
    if (r.total === 0) continue;
    const hit = r.done > 0 && r.done === r.total;
    flags.push({ isToday: i === 0, hit, any: r.done > 0 });
    if (hit) { run++; if (run > best) best = run; } else run = 0;
  }
  for (let i = flags.length - 1; i >= 0; i--) {
    if (flags[i].hit) cur++;
    else if (flags[i].isToday) continue; // today still in progress
    else break;
  }
  return { current: cur, best };
}

/** Compact summary used by the Desk card and Today overview. */
export function habitsSummary(now = new Date()) {
  const list = S.lib.habits || [];
  const today = dayRate(list, now);
  const { current, best } = streaks(list, now);
  const days7 = Array.from({ length: 7 }, (_, i) => dayRate(list, addDays(now, i - 6)));
  return { count: list.length, done: today.done, total: today.total, streak: current, best, days7 };
}

/** 1-tap Daily Journal: opens today's reflection note or creates one linked to today's habits. */
export function openDailyJournal(date = new Date()) {
  const key = dayKey(date);
  const existing = S.lib.notes.find(n => !n.filed && n.kind === 'Text' && n.journalDate === key);
  if (existing) return go({ note: existing.id });
  const title = date.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const due = (S.lib.habits || []).filter(x => scheduledOn(x, date));
  const lines = due.length
    ? ['', '# Today’s Habits', ...due.map(x => {
      if (isSkippedOn(x, key)) return `– ${x.title} (skipped)`;
      const v = valueOn(x, key), t = targetOf(x), ok = v >= t;
      return `${ok ? '✓' : '○'} ${x.title}${x.mode === 'count' ? ` (${v} of ${t}${x.unit ? ' ' + x.unit : ''})` : ''}`;
    })]
    : [];
  const created = add('Text', {
    title,
    body: `How did today go?\n${lines.join('\n')}`.trim(),
    labels: ['Journal'],
    journalDate: key,
  });
  go({ note: created.id });
}

function ringSvg(done, total, size = 76, stroke = 7) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, pct = total ? done / total : 0;
  const ns = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const s = el('svg', { width: size, height: size, viewBox: `0 0 ${size} ${size}`, class: 'hb-ring-svg', 'aria-hidden': 'true' });
  s.append(
    el('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: 'currentColor', 'stroke-width': stroke, opacity: '.14' }),
    el('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: '#4cd964', 'stroke-width': stroke, 'stroke-linecap': 'round', 'stroke-dasharray': c, 'stroke-dashoffset': c * (1 - pct), transform: `rotate(-90 ${size / 2} ${size / 2})` }),
  );
  return s;
}

const heatClass = (pct, isFuture) => {
  if (isFuture || pct < 0) return 'blank'; // not 'none': that class is the app's big empty-state box
  if (pct === 0) return 'miss';
  if (pct < 0.45) return 'l1';
  if (pct < 0.8) return 'l2';
  if (pct < 1) return 'l3';
  return 'l4';
};

const ordinal = n => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Which week a Sunday or Monday shows: on Sunday the week ending today, on Monday the one that ended yesterday. */
const weekEnd = (today = new Date()) => (today.getDay() === 1 ? addDays(today, -1) : today);

/** The weekly summary: what was kept up over seven days and where it slipped. */
export function openWeek(end = new Date()) {
  const r = weekReport(S.lib.habits || [], end), today = new Date();
  const short = d => d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  const title = sameDay(r.end, today) ? 'Your week' : sameDay(r.end, addDays(today, -1)) ? 'Last week' : 'Week ending ' + short(r.end);
  const line = (x, tint, name) => h('div', { className: 'row' },
    h('i', { style: `--c:${tint}` }, icon(name, 18)),
    h('span', {}, x.title, h('small', {}, x.total ? `${x.done} of ${x.total} days` + (x.skipped ? ` · ${x.skipped} skipped` : '') : `Skipped ${x.skipped === 1 ? 'its one day' : `all ${x.skipped} days`}`)));
  const part = (head, rows, tint, name) => rows.length ? [h('h3', { className: 'hb-wk-h' }, head), h('div', { className: 'hb-wk-list' }, rows.map(x => line(x, tint, name)))] : [];
  const middle = r.habits.filter(x => x.total && x.pct >= 0.5 && x.pct < 1);
  const onlySkipped = r.habits.filter(x => !x.total);
  if (!r.total) return sheet(title, `${short(r.start)} to ${short(r.end)}`, [h('p', { className: 'aside' }, r.habits.length ? 'Every habit this week was skipped, so there’s nothing to count.' : 'No habits were due this week.')]);
  return sheet(title, `${short(r.start)} to ${short(r.end)}`, [
    h('div', { className: 'hb-wk-top' },
      h('div', { className: 'hb-ring-wrap' }, ringSvg(r.done, r.total, 82, 8), h('b', {}, `${Math.round(r.pct * 100)}%`)),
      h('div', {}, h('b', {}, `${r.done} of ${r.total} done`),
        h('small', {}, [r.best && `Best day: ${DAY_NAMES[r.best.date.getDay()]}`, r.worst && `Hardest: ${DAY_NAMES[r.worst.date.getDay()]}`].filter(Boolean).join(' · ') || 'Every day went the same way'))),
    h('div', { className: 'hb-wk-days' }, r.days.map(d => h('div', {},
      h('i', { className: 'hb-px ' + heatClass(d.open && !d.done ? -1 : d.pct, false) + (d.open ? ' now' : ''), title: `${short(d.date)}: ${d.done}/${d.total}` }),
      h('small', {}, DAYS[d.date.getDay()])))),
    ...part('Kept up', r.kept, candy.Lime, 'check'),
    ...part('Mostly kept', middle, candy.Sky, 'circle-dot'),
    ...part('Slipped', r.slipped, candy.Tomato, 'minus'),
    ...part('Rested', onlySkipped, candy.Grape, 'moon'),
  ]);
}

let wantCreate = false;
export function askNewHabit() { wantCreate = true; }

export function habitsScreen() {
  const root = h('div', { className: 'page desktop habits' });
  let tab = 'today', offset = 0, filterId = 'all', monthDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const openEditor = (existing, dayKeyShown) => {
    const isEdit = !!existing;
    const state = {
      title: existing?.title || '',
      kind: existing?.kind || 'build',
      mode: existing?.mode || 'tick',
      target: existing?.target || 20,
      unit: existing?.unit || 'min',
      repeat: existing?.repeat || 'daily',
      days: existing?.days ? [...existing.days] : [1, 2, 3, 4, 5],
      chain: existing?.chain || '',
      remindTime: existing?.remindTime || '',
    };
    const titleInput = h('input', { placeholder: 'Add title (e.g. Daily Reading, Run)', ariaLabel: 'Habit title', value: state.title, maxLength: 120 });
    const targetInput = h('input', { type: 'number', min: 1, max: 999, value: String(state.target), ariaLabel: 'Daily target' });
    const unitInput = h('input', { placeholder: 'min, glasses, pages…', value: state.unit, ariaLabel: 'Unit', maxLength: 18 });
    const chainInput = h('input', { placeholder: 'Optional group (e.g. Morning Routine)', value: state.chain, ariaLabel: 'Chain group', maxLength: 36 });
    const timeInput = h('input', { type: 'time', value: state.remindTime, ariaLabel: 'Time of day' });
    // Dingo rings while it's open; a calendar rings when it's closed too
    const asEvent = () => ({ id: existing?.id, title: titleInput.value.trim() || 'Habit', remindTime: timeInput.value, repeat: state.repeat, days: state.days });
    const calendarRows = h('div', { hidden: !state.remindTime },
      h('p', { className: 'aside' }, 'Dingo reminds you while it’s open. To be reminded when it’s closed too, also put it in your calendar:'),
      h('div', { className: 'field hb-cal' },
      h('button', { type: 'button', className: 'row', onclick: () => open(habitCalendarLink(asEvent()), '_blank', 'noopener') }, h('i', { style: `--c:${candy.Sky}` }, icon('calendar-plus', 19)), h('span', {}, 'Google Calendar', h('small', {}, 'Opens with it filled in. Tap Save there')), icon('external-link', 18)),
      h('button', { type: 'button', className: 'row', onclick: () => saveBlob(new Blob([habitCalendarFile(asEvent())], { type: 'text/calendar' }), 'Dingo habit.ics') }, h('i', { style: `--c:${candy.Tangerine}` }, icon('file-down', 19)), h('span', {}, 'Another calendar', h('small', {}, 'Saves a small file your calendar app opens')))));
    timeInput.addEventListener('input', () => { calendarRows.hidden = !timeInput.value; });

    const countRow = h('div', { className: 'hb-form-pair', hidden: state.mode !== 'count' },
      h('label', {}, 'Target', h('div', { className: 'field' }, targetInput)),
      h('label', {}, 'Unit', h('div', { className: 'field' }, unitInput)));
    const customDays = h('div', { className: 'hb-day-picks', hidden: state.repeat !== 'custom' });
    const drawDays = () => customDays.replaceChildren(...DAYS.map((lbl, idx) => h('button', {
      type: 'button', className: state.days.includes(idx) ? 'on' : '',
      onclick: () => {
        if (state.days.includes(idx)) { if (state.days.length > 1) state.days = state.days.filter(x => x !== idx); }
        else state.days = [...state.days, idx].sort();
        drawDays();
      },
    }, lbl)));
    drawDays();

    const seg = (opts, cur, pick) => {
      const box = h('div', { className: 'segments' });
      const paint = () => box.replaceChildren(...opts.map(([val, lbl]) => h('button', { type: 'button', className: cur() === val ? 'on' : '', onclick: () => { pick(val); paint(); } }, lbl)));
      paint();
      return box;
    };

    const repeatBox = h('div', { className: 'hb-pills' });
    const drawRepeat = () => repeatBox.replaceChildren(...[['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends'], ['custom', 'Custom…']].map(([val, lbl]) => h('button', {
      type: 'button', className: 'chip' + (state.repeat === val ? ' on' : ''),
      onclick: () => { state.repeat = val; customDays.hidden = val !== 'custom'; drawRepeat(); },
    }, lbl)));
    drawRepeat();

    const chains = [...new Set((S.lib.habits || []).map(x => (x.chain || '').trim()).filter(Boolean))];
    const chainChips = chains.length > 0 && h('div', { className: 'quick' }, chains.map(c => h('button', { type: 'button', className: 'chip', onclick: () => { chainInput.value = c; } }, c)));

    const save = () => {
      const title = titleInput.value.trim();
      if (!title) { titleInput.focus(); return toast('Give your habit a name.'); }
      const payload = {
        title,
        kind: state.kind,
        mode: state.mode,
        target: state.mode === 'count' ? Math.max(1, parseInt(targetInput.value, 10) || 1) : 1,
        unit: state.mode === 'count' ? unitInput.value.trim() : '',
        repeat: state.repeat,
        days: state.repeat === 'custom' ? state.days : [0, 1, 2, 3, 4, 5, 6],
        chain: chainInput.value.trim(),
        remindTime: timeInput.value,
      };
      if (payload.remindTime) askToNotify();
      if (isEdit) { patchHabit(existing.id, payload); toast('Habit updated'); }
      else { addHabit(payload); toast(`“${title}” added`); }
      d.close();
      draw();
    };

    const drop = () => {
      dialog({
        title: `Delete “${existing.title}”?`, name: 'trash-2', danger: true,
        body: 'Its streak and completion history will be removed from your Drive.',
        yes: 'Delete',
        go: () => { removeHabit(existing.id); d.close(); draw(); toast('Habit deleted'); },
      });
    };

    const d = sheet(isEdit ? 'Edit habit' : 'New habit', 'Synced privately in your Google Drive', [
      h('div', { className: 'hb-form' },
        h('div', { className: 'field' }, titleInput),
        seg([['build', 'Build a habit'], ['break', 'Break a habit']], () => state.kind, v => { state.kind = v; }),
        h('div', { className: 'hb-group' },
          h('label', {}, 'What counts as success?'),
          seg([['tick', 'Just tick it off'], ['count', 'Count / Minutes']], () => state.mode, v => { state.mode = v; countRow.hidden = v !== 'count'; }),
          countRow),
        h('div', { className: 'hb-group' }, h('label', {}, 'Repeat'), repeatBox, customDays),
        h('div', { className: 'hb-group' },
          h('label', {}, 'Chain / Group (optional)'),
          h('div', { className: 'field' }, chainInput),
          chainChips),
        h('div', { className: 'hb-group' },
          h('label', {}, 'Time of day (optional)'),
          h('div', { className: 'field' }, timeInput),
          calendarRows),
        isEdit && dayKeyShown && h('div', { className: 'hb-group hb-skip-group' },
          h('label', {}, 'Rest or sick day'),
          isSkippedOn(existing, dayKeyShown)
            ? pill(`Undo skip for ${dayLabel(dayKeyShown)}`, () => { d.close(); setSkip(existing, dayKeyShown, false); }, { name: 'rotate-ccw' })
            : pill(`Skip ${dayLabel(dayKeyShown)}`, () => { d.close(); setSkip(existing, dayKeyShown, true); }, { name: 'minus' }),
          h('small', { className: 'hb-skip-note' }, 'A skipped day doesn’t count against your streak.')),
        h('div', { className: 'pair' },
          pill(isEdit ? 'Save changes' : 'Save habit', save, { tint: candy.Lime }),
          isEdit && pill('Delete', drop, { tint: candy.Tomato }))),
    ]);
    setTimeout(() => titleInput.focus(), 60);
  };

  const quickAddStarters = () => {
    const presets = [
      { title: 'Daily Reading', kind: 'build', mode: 'count', target: 20, unit: 'min', repeat: 'daily', chain: 'Evening Wind-down', remindTime: '20:30' },
      { title: 'Drink Water', kind: 'build', mode: 'count', target: 8, unit: 'glasses', repeat: 'daily', chain: '' },
      { title: 'Morning Walk', kind: 'build', mode: 'tick', target: 1, unit: '', repeat: 'daily', chain: 'Morning Routine', remindTime: '07:30' },
      { title: 'Stretch', kind: 'build', mode: 'tick', target: 1, unit: '', repeat: 'daily', chain: 'Morning Routine' },
    ];
    for (const p of presets) addHabit(p);
    toast('Added 4 starter habits');
    draw();
  };

  const dayLabel = key => {
    const t = dayKey(new Date()), y = dayKey(addDays(new Date(), -1));
    if (key === t) return 'today';
    if (key === y) return 'yesterday';
    const [yy, mm, dd] = key.split('-').map(Number);
    return new Date(yy, mm - 1, dd).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  };

  const setSkip = (hb, key, on) => {
    const before = hb.logs?.[key];
    logHabit(hb.id, key, on ? SKIP : 0);
    draw();
    toast(on ? `Skipped “${hb.title}” for ${dayLabel(key)}. Your streak is safe.` : `“${hb.title}” is back on for ${dayLabel(key)}`,
      'Undo', () => { logHabit(hb.id, key, Number(before) || 0); draw(); });
  };

  const toggleHabit = (hb, key) => {
    const cur = valueOn(hb, key), target = targetOf(hb);
    if (hb.mode === 'count') {
      const next = cur >= target ? 0 : cur + 1;
      logHabit(hb.id, key, next);
      if (next === target) toast(`“${hb.title}” completed!`);
    } else {
      logHabit(hb.id, key, cur >= 1 ? 0 : 1);
    }
    draw();
  };

  // Press and hold a habit's check button to skip it for that day.
  const holdToSkip = (btn, hb, key) => {
    let timer = 0, held = false, x0 = 0, y0 = 0;
    const stop = () => { clearTimeout(timer); timer = 0; };
    btn.addEventListener('pointerdown', e => {
      held = false; x0 = e.clientX; y0 = e.clientY; stop();
      timer = setTimeout(() => { held = true; timer = 0; navigator.vibrate?.(15); setSkip(hb, key, true); }, 550);
    });
    btn.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 10) stop(); });
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(t, stop);
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.addEventListener('click', e => { if (held) { held = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  };

  const habitRow = (hb, key) => {
    const val = valueOn(hb, key), target = targetOf(hb), done = val >= target, skipped = isSkippedOn(hb, key);
    const action = skipped
      ? h('button', {
        type: 'button', className: 'hb-check skip',
        ariaLabel: `${hb.title}: skipped. Tap to undo the skip`,
        onclick: e => { e.stopPropagation(); setSkip(hb, key, false); },
      }, icon('minus', 18))
      : hb.mode === 'count'
      ? h('button', {
        type: 'button', className: 'hb-check count' + (done ? ' on' : ''),
        ariaLabel: `${hb.title}: ${val} of ${target}. Tap to log`,
        onclick: e => { e.stopPropagation(); toggleHabit(hb, key); },
      }, done ? icon('check', 18) : h('span', {}, val > 0 ? `${val}/${target}` : String(target)))
      : h('button', {
        type: 'button', className: 'hb-check' + (done ? ' on' : ''),
        role: 'checkbox', ariaChecked: String(done), ariaLabel: hb.title,
        onclick: e => { e.stopPropagation(); toggleHabit(hb, key); },
      }, icon('check', 18));
    if (!skipped) holdToSkip(action, hb, key);
    return h('div', { className: 'hb-row' + (done ? ' done' : '') + (skipped ? ' skipped' : ''), role: 'button', tabIndex: 0, onclick: () => openEditor(hb, key), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEditor(hb, key); } } },
      h('div', { className: 'hb-row-txt' },
        h('b', {}, hb.title),
        h('small', {}, skipped ? 'Skipped · streak kept' : subtitleOf(hb), !skipped && hb.remindTime && ` · ${hb.remindTime}`)),
      action);
  };

  const todayView = (list, today) => {
    const viewDate = addDays(today, offset), key = dayKey(viewDate);
    const due = list.filter(x => scheduledOn(x, viewDate));
    const counted = due.filter(x => !isSkippedOn(x, key));
    const doneNow = counted.filter(x => isDoneOn(x, key)).length;
    const { current, best } = streaks(list, today);

    // 14-day momentum grid
    const days14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
    let momDone = 0, momTotal = 0;
    const cells = days14.map(d => {
      const r = dayRate(list, d);
      momDone += r.done; momTotal += r.total;
      return h('span', { className: 'hb-px ' + heatClass(r.pct, false) + (sameDay(d, today) ? ' now' : ''), title: `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}: ${r.done}/${r.total}` });
    });

    const dateTitle = offset === 0 ? 'Today' : offset === -1 ? 'Yesterday' : viewDate.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

    // Group chained vs standalone habits
    const chains = new Map(), solo = [];
    for (const hb of due) {
      const c = (hb.chain || '').trim();
      if (c) { if (!chains.has(c)) chains.set(c, []); chains.get(c).push(hb); }
      else solo.push(hb);
    }

    const groups = [];
    for (const [name, items] of chains) {
      const live = items.filter(x => !isSkippedOn(x, key)), cDone = live.filter(x => isDoneOn(x, key)).length;
      groups.push(h('section', { className: 'hb-chain glass' },
        h('header', { className: 'hb-chain-head' },
          h('span', {}, icon('layers', 15), h('b', {}, name)),
          h('small', {}, `${cDone}/${live.length}`)),
        h('div', { className: 'hb-chain-list' }, items.map(x => habitRow(x, key)))));
    }
    for (const hb of solo) groups.push(h('div', { className: 'hb-solo glass' }, habitRow(hb, key)));

    return h('div', { className: 'hb-body' },
      h('div', { className: 'hb-bento' },
        h('div', { className: 'hb-card hb-ring-card glass' },
          h('div', { className: 'hb-ring-wrap' }, ringSvg(doneNow, counted.length, 82, 8), h('b', {}, `${doneNow}/${counted.length}`)),
          h('small', {}, offset === 0 ? 'Today' : dateTitle)),
        h('button', { type: 'button', className: 'hb-card hb-mom-card glass', onclick: () => { tab = 'progress'; draw(); } },
          h('div', { className: 'hb-mom-head' }, h('span', {}, 'MOMENTUM'), icon('chevron-right', 15)),
          h('div', { className: 'hb-mom-body' },
            h('div', { className: 'hb-px-grid' }, cells),
            h('div', { className: 'hb-mom-num' }, h('b', {}, String(momDone)), h('small', {}, `of ${momTotal}`))))),
      h('div', { className: 'hb-actions' },
        h('button', { type: 'button', className: 'hb-act glass', onclick: () => openDailyJournal(viewDate) }, icon('scroll-text', 18), h('span', {}, 'Journal')),
        h('button', { type: 'button', className: 'hb-act glass', onclick: () => { tab = 'progress'; draw(); } }, icon('sparkles', 18), h('span', {}, current ? `${current} day streak` : `${best || 0} best`)),
        h('button', { type: 'button', className: 'hb-act glass', onclick: () => openEditor(null) }, icon('plus', 18), h('span', {}, 'New habit'))),
      offset === 0 && list.length > 0 && (today.getDay() === 0 || today.getDay() === 1) && (() => {
        const r = weekReport(list, weekEnd(today));
        return r.total ? h('button', { type: 'button', className: 'hb-week glass', onclick: () => openWeek(weekEnd(today)) },
          icon('sparkles', 18),
          h('span', {}, h('b', {}, today.getDay() === 0 ? 'Your week' : 'Last week'), h('small', {}, `${r.done} of ${r.total} done · ${r.slipped.length ? r.slipped.length + ' slipped' : 'nothing slipped'}`)),
          icon('chevron-right', 16)) : null;
      })(),
      h('div', { className: 'hb-daynav' + (slide ? ' slide-' + slide : '') },
        h('button', { type: 'button', className: 'glass circle', style: 'width:36px;height:36px', ariaLabel: 'Previous day', onclick: () => { offset--; slide = 'back'; draw(); slide = ''; } }, icon('chevron-left', 18)),
        h('h2', {}, dateTitle),
        h('button', { type: 'button', className: 'glass circle', style: 'width:36px;height:36px', ariaLabel: 'Next day', disabled: offset >= 0, onclick: () => { if (offset < 0) { offset++; slide = 'fwd'; draw(); slide = ''; } } }, icon('chevron-right', 18))),
      list.length === 0
        ? h('div', { className: 'hb-empty glass' },
          icon('circle-dot', 36),
          h('h3', {}, 'Build momentum every day'),
          h('p', {}, 'Track daily habits, chains, and streaks privately in your own Google Drive — right alongside your notes and Journal.'),
          h('div', { className: 'pair' },
            pill('Create first habit', () => openEditor(null), { tint: candy.Lime, name: 'plus' }),
            pill('Load 4 starter habits', quickAddStarters)))
        : due.length === 0
          ? h('div', { className: 'hb-empty glass' }, h('h3', {}, 'Rest day'), h('p', {}, 'No habits are scheduled for this day.'))
          : h('div', { className: 'hb-list' + (slide ? ' slide-' + slide : '') }, groups));
  };

  const progressView = (list, today) => {
    const scope = filterId === 'all' ? list : list.filter(x => x.id === filterId);
    const { current, best } = streaks(scope, today);

    // Weekday averages (last 60 days)
    const wkSum = Array(7).fill(0), wkCnt = Array(7).fill(0);
    for (let i = 0; i < 60; i++) {
      const d = addDays(today, -i), r = dayRate(scope, d);
      if (r.total > 0) { wkSum[d.getDay()] += r.pct; wkCnt[d.getDay()]++; }
    }
    const wkPct = wkSum.map((s, i) => (wkCnt[i] ? Math.round((s / wkCnt[i]) * 100) : 0));

    // Last 14 days hit count
    let last14 = 0;
    for (let i = 0; i < 14; i++) {
      const r = dayRate(scope, addDays(today, -i));
      if (r.total > 0 && r.done > 0) last14++;
    }
    const badge = last14 >= 12 ? 'Dedicated' : last14 >= 7 ? 'Consistent' : last14 >= 3 ? 'Building' : 'Starting';

    // Monthly calendar
    const yr = monthDate.getFullYear(), mo = monthDate.getMonth();
    const firstDow = new Date(yr, mo, 1).getDay(), daysInMonth = new Date(yr, mo + 1, 0).getDate();
    const calCells = [
      ...DAYS.map(d => h('span', { className: 'hb-cal-dow' }, d)),
      ...Array.from({ length: firstDow }, () => h('span', { className: 'hb-cal-pad' })),
      ...Array.from({ length: daysInMonth }, (_, idx) => {
        const d = new Date(yr, mo, idx + 1), future = d > today;
        const r = future ? { pct: -1 } : dayRate(scope, d);
        return h('span', { className: 'hb-cal-day ' + heatClass(r.pct, future) + (sameDay(d, today) ? ' now' : '') }, String(idx + 1));
      }),
    ];

    // Year in Pixels (current year)
    const yearNow = today.getFullYear();
    let yrDone = 0, yrSched = 0;
    const cols = MONTHS.map((mName, mIdx) => {
      const maxD = new Date(yearNow, mIdx + 1, 0).getDate();
      const colCells = [];
      for (let day = 1; day <= 31; day++) {
        if (day > maxD) { colCells.push(h('i', { className: 'hb-yp pad' })); continue; }
        const d = new Date(yearNow, mIdx, day), future = d > today;
        const r = future ? { done: 0, total: 0, pct: -1 } : dayRate(scope, d);
        if (!future && r.total > 0) { yrSched++; if (r.done === r.total) yrDone++; }
        colCells.push(h('i', { className: 'hb-yp ' + heatClass(r.pct, future) }));
      }
      return h('div', { className: 'hb-yp-col' }, h('small', {}, mName), ...colCells);
    });
    const yrPct = yrSched ? Math.round((yrDone / yrSched) * 100) : 0;

    return h('div', { className: 'hb-body' },
      list.length > 0 && h('div', { className: 'hb-filter-bar' },
        h('button', { type: 'button', className: 'chip glass' + (filterId === 'all' ? ' on' : ''), onclick: () => { filterId = 'all'; draw(); } }, 'All habits'),
        ...list.map(hb => h('button', { type: 'button', className: 'chip glass' + (filterId === hb.id ? ' on' : ''), onclick: () => { filterId = hb.id; draw(); } }, hb.title))),
      list.length > 0 && h('button', { type: 'button', className: 'hb-week glass', onclick: () => openWeek(today) },
        icon('sparkles', 18),
        h('span', {}, h('b', {}, 'Weekly summary'), h('small', {}, 'The last seven days, habit by habit')),
        icon('chevron-right', 16)),
      h('section', { className: 'hb-card glass hb-stat-card' },
        h('div', { className: 'hb-stat-top' },
          h('span', { className: 'hb-streak-line' }, h('b', {}, `⚡ ${current}`), h('span', {}, `Best ${best}`)),
          h('span', { className: 'hb-badge' }, badge)),
        h('div', { className: 'hb-bars' }, DAYS.map((d, i) => h('div', { className: 'hb-bar-col' },
          h('div', { className: 'hb-bar-track' }, h('i', { style: `height:${Math.max(6, wkPct[i])}%`, className: wkPct[i] >= 75 ? 'high' : wkPct[i] > 0 ? 'mid' : '' })),
          h('small', { className: today.getDay() === i ? 'now' : '' }, d))))),
      h('section', { className: 'hb-card glass hb-cal-card' },
        h('div', { className: 'hb-cal-head' },
          h('button', { type: 'button', className: 'circle glass', style: 'width:34px;height:34px', ariaLabel: 'Previous month', onclick: () => { monthDate = new Date(yr, mo - 1, 1); draw(); } }, icon('chevron-left', 16)),
          h('b', {}, `${FULL_MONTHS[mo]} ${yr}`),
          h('button', { type: 'button', className: 'circle glass', style: 'width:34px;height:34px', ariaLabel: 'Next month', disabled: yr === today.getFullYear() && mo >= today.getMonth(), onclick: () => { monthDate = new Date(yr, mo + 1, 1); draw(); } }, icon('chevron-right', 16))),
        h('div', { className: 'hb-cal-grid' }, calCells),
        h('div', { className: 'hb-legend' }, h('small', {}, '0%'), ...['miss', 'l1', 'l2', 'l3', 'l4'].map(c => h('i', { className: 'hb-px ' + c })), h('small', {}, '100%'))),
      h('section', { className: 'hb-card glass hb-year-card' },
        h('div', { className: 'hb-year-head' },
          h('div', {}, h('small', {}, `YEAR IN PIXELS · ${yearNow}`), h('div', { className: 'hb-year-big' }, h('b', {}, `${yrPct}%`), h('span', {}, `${yrDone} of ${yrSched} days`))),
          h('span', { className: 'hb-badge' }, badge)),
        h('div', { className: 'hb-yp-wrap' }, cols),
        h('p', { className: 'hb-year-foot' }, `${last14} of your last 14 days active`)));
  };

  const draw = () => {
    const today = new Date(), list = S.lib.habits || [];
    const hr = today.getHours();
    const hello = hr >= 5 && hr < 12 ? 'Good morning' : hr >= 12 && hr < 17 ? 'Good afternoon' : 'Good evening';
    const niceDate = `${today.toLocaleDateString([], { weekday: 'long' })}, ${today.toLocaleDateString([], { month: 'long' })} ${ordinal(today.getDate())}`;
    const addBtn = circle('plus', 'New habit', () => openEditor(null), 44, 22);
    const tabs = h('div', { className: 'tabs glass hb-tabs' },
      h('button', { type: 'button', ariaPressed: String(tab === 'today'), onclick: () => { tab = 'today'; draw(); } }, 'Today'),
      h('button', { type: 'button', ariaPressed: String(tab === 'progress'), onclick: () => { tab = 'progress'; draw(); } }, 'Progress & Year'));
    root.replaceChildren(
      h('header', { className: 'top' }, backButton(back), h('div', { className: 'hb-head-txt' }, h('small', {}, niceDate), h('h1', {}, hello)), addBtn),
      tabs,
      tab === 'today' ? todayView(list, today) : progressView(list, today));
  };
  // Swipe left or right on the Today tab to move between days.
  let slide = '', sx = 0, sy = 0, swiping = false;
  root.addEventListener('touchstart', e => {
    swiping = false;
    if (tab !== 'today' || e.touches.length !== 1) return;
    if (e.target.closest('input, textarea, select, .hb-px-grid, .tabs, dialog')) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; swiping = true;
  }, { passive: true });
  root.addEventListener('touchend', e => {
    if (!swiping) return;
    swiping = false;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx > 0) { offset--; slide = 'back'; }
    else if (offset < 0) { offset++; slide = 'fwd'; }
    else return;
    draw(); slide = '';
  }, { passive: true });

  root.refresh = draw;
  draw();
  if (wantCreate) { wantCreate = false; setTimeout(() => { if (root.isConnected) openEditor(null); }, 40); }
  return root;
}
