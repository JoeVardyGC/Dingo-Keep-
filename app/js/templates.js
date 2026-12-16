// Quick starter templates for notes, checklists, mind maps, and receipt scans.
import { add, uid } from './store.js';
import { candy, h, icon, sheet, shortDate, toast } from './ui.js';
import { go } from './nav.js';

const todayLabel = () => shortDate(Date.now());
const studyMap = () => JSON.stringify({
  v: 1,
  layout: 'both',
  root: {
    id: 'root',
    t: 'Study Topic',
    k: [
      { id: 'c1', t: 'Core Concepts', k: [{ id: 'c1a', t: 'Definition' }, { id: 'c1b', t: 'Key Formula' }] },
      { id: 'c2', t: 'Examples', k: [{ id: 'c2a', t: 'Real-world case' }] },
      { id: 'c3', t: 'Key Terms' },
      { id: 'c4', t: 'Exam Questions' },
    ],
  },
});

export function openTemplates(folder = '') {
  const mk = (kind, fields) => {
    d.close();
    const made = add(kind, { folder, ...fields });
    go({ note: made.id });
  };
  const items = [
    ['Lecture Notes', 'scroll-text', candy.Sky, 'Structured topic, key concepts, questions & summary', () => mk('Text', {
      title: 'Lecture Notes',
      body: `# Topic\n**Course:** \n**Date:** ${todayLabel()}\n\n# Key concepts\n- \n\n# Questions to review\n- \n\n# Summary\n`,
      labels: ['Study'],
    })],
    ['Meeting Minutes', 'file-pen-line', candy.Grape, 'Agenda, attendees, decisions & action items', () => mk('Text', {
      title: 'Meeting Minutes',
      body: `# Agenda\n**Attendees:** \n**Date:** ${todayLabel()}\n\n# Decisions\n- \n\n# Action items\n- `,
      labels: ['Work'],
    })],
    ['Daily Checklist', 'list-checks', candy.Mint, 'Ready-made daily priorities checklist', () => mk('List', {
      title: `Daily Checklist · ${todayLabel()}`,
      items: [
        { id: uid(), text: 'Top priority for today', done: false },
        { id: uid(), text: 'Follow up on messages', done: false },
        { id: uid(), text: 'Review notes & PDFs', done: false },
        { id: uid(), text: 'Plan tomorrow', done: false },
      ],
    })],
    ['Study Mind Map', 'list-tree', candy.Tangerine, 'Multi-branch study canvas for exams & revision', () => mk('Map', {
      title: 'Study Mind Map',
      map: studyMap(),
      body: 'Core Concepts\n  Definition\n  Key Formula\nExamples\n  Real-world case\nKey Terms\nExam Questions',
      labels: ['Study'],
    })],
    ['Receipt Scan', 'file-scan', candy.Tomato, 'Scan paper receipts with automatic searchable OCR', () => {
      d.close();
      go({ tool: { name: 'scan' } });
      toast('Align your receipt — Dingo scans and reads words automatically.');
    }],
  ];
  const d = sheet('Quick templates', 'Start with a ready-made layout', items.map(([label, name, colour, sub, act]) =>
    h('button', { className: 'row', onclick: act }, h('i', { style: `--c:${colour}` }, icon(name, 19)), h('span', {}, label, h('small', {}, sub)), icon('chevron-right', 18))));
  return d;
}
