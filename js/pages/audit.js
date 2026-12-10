/* Audit log: every published catalog change, newest first, with a CSV export. */
import { store } from '../store.js';
import { toCsv } from '../domain/csv.js';
import { downloadText } from '../lib/download.js';
import { formatDateTime, plural } from '../lib/format.js';
import { $, button, h, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/toast.js';
import { startPage } from '../ui/shell.js';

function draw(state) {
  const audit = state.audit;
  $('#export').disabled = audit.length === 0;
  render(
    $('#log'),
    audit.length === 0
      ? h(
          'div',
          { class: 'no-match' },
          h('div', { style: { display: 'flex', justifyContent: 'center', color: 'var(--faint)' } }, icon('history', 'icon-xl')),
          h('p', { class: 'mt-4' }, 'No changes published yet.'),
          h('p', { class: 'small muted mt-2' }, 'Publish a draft from the curriculum catalog and it shows up here.'),
          button({ variant: 'secondary', href: 'admin.html', label: 'Open the curriculum catalog', class: 'mt-6' }),
        )
      : h(
          'div',
          { class: 'table-card table-scroll' },
          h(
            'table',
            { class: 'data-table', style: { minWidth: '720px' } },
            h('caption', { class: 'sr-only' }, 'Published catalog changes'),
            h('thead', {}, h('tr', {}, ['When', 'Actor', 'Action', 'Target', 'Details'].map((t) => h('th', { scope: 'col' }, t)))),
            h(
              'tbody',
              {},
              audit.map((a) =>
                h('tr', {}, h('td', { class: 'muted nowrap' }, formatDateTime(a.at)), h('td', {}, a.actor), h('td', { style: { fontWeight: 600 } }, a.action), h('td', { class: 'cell-code' }, a.target), h('td', { class: 'muted' }, a.details)),
              ),
            ),
          ),
        ),
  );
}

const initial = startPage({ role: 'admin', title: 'Audit log' });
if (initial) {
  $('#export').addEventListener('click', () => {
    const audit = store.getState().audit;
    const csv = toCsv(
      audit.map((a) => ({ when: new Date(a.at).toISOString(), actor: a.actor, action: a.action, target: a.target, details: a.details })),
      [
        { key: 'when', label: 'When' },
        { key: 'actor', label: 'Actor' },
        { key: 'action', label: 'Action' },
        { key: 'target', label: 'Target' },
        { key: 'details', label: 'Details' },
      ],
    );
    downloadText('audit-log.csv', csv);
    toast(`Exported ${plural(audit.length, 'entry', 'entries')}.`);
  });
  draw(initial);
  store.subscribe(draw);
}
