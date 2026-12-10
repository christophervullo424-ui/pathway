/* Users & roles: add people, change roles, assign students to advisors, remove people. */
import { store } from '../store.js';
import { advisors, ROLE_LABELS, ROLES, studentsOf } from '../domain/users.js';
import { plural } from '../lib/format.js';
import { $, button, h, keepFocus, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { confirmDialog, openDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { statTile } from '../ui/parts.js';
import { startPage } from '../ui/shell.js';
import { field, select } from './student-common.js';

const ui = { query: '', role: 'all' };
const ORDER = { admin: 0, advisor: 1, student: 2 };

/** Runs a users change and explains a refusal. */
function apply(result, success) {
  if (result.ok) toast(success);
  else {
    toast(result.message, 'warn');
    keepFocus(() => draw(store.getState()));
  }
}

function openAddUser() {
  const users = store.getState().users;
  const advisorList = advisors(users);
  let role = 'student';
  const name = field('Name', (id) => h('input', { id, class: 'input', maxlength: 60, placeholder: 'e.g. Ana Ruiz', autocomplete: 'off' }));
  const email = field('Kent email', (id, hintId) => h('input', { id, class: 'input', type: 'email', autocapitalize: 'none', spellcheck: 'false', placeholder: 'aruiz5@kent.edu', 'aria-describedby': hintId }), { hint: 'Must end in @kent.edu.' });
  const roleSel = field('Role', (id) => select(id, ROLES.map((r) => [r, ROLE_LABELS[r]]), role, { onChange: (e) => ((role = e.target.value), (advisorSel.hidden = role !== 'student')) }));
  const advisorSel = field('Advisor', (id) => select(id, advisorList.map((a) => [a.email, a.name]), advisorList[0]?.email));
  const error = h('p', { class: 'callout callout-problem', role: 'alert', hidden: true });
  openDialog({
    title: 'Add a user',
    description: 'They sign in with this Kent email. Advisors and admins can only sign in once they’re added here.',
    size: 'sm',
    body: h('div', { class: 'stack', style: { '--gap': '18px' } }, name, email, h('div', { class: 'form-grid-2' }, roleSel, advisorSel), error),
    footer: (close) => [
      button({ variant: 'ghost', label: 'Cancel', onClick: () => close() }),
      button({
        label: 'Add user',
        onClick: () => {
          const result = store.addUser({
            name: name.querySelector('input').value,
            email: email.querySelector('input').value,
            role,
            advisorEmail: advisorSel.querySelector('select').value,
          });
          if (!result.ok) {
            error.hidden = false;
            render(error, icon('circle-alert', 'icon-sm'), h('span', {}, result.message));
            return;
          }
          toast(`${name.querySelector('input').value.trim()} added as ${ROLE_LABELS[role].toLowerCase()}.`);
          close();
        },
      }),
    ],
  });
}

function draw(state) {
  const users = Object.values(state.users).sort((a, b) => ORDER[a.role] - ORDER[b.role] || a.name.localeCompare(b.name));
  const advisorList = advisors(state.users);
  const me = state.session?.email;
  render(
    $('#stats'),
    statTile({ label: 'Students', value: users.filter((u) => u.role === 'student').length, tone: 'indigo' }),
    statTile({ label: 'Advisors', value: advisorList.length, tone: 'teal' }),
    statTile({ label: 'Catalog admins', value: users.filter((u) => u.role === 'admin').length, tone: 'blue' }),
    statTile({ label: 'Total users', value: users.length, tone: 'yellow' }),
  );
  const q = ui.query.trim().toLowerCase();
  const shown = users.filter((u) => (ui.role === 'all' || u.role === ui.role) && (!q || u.name.toLowerCase().includes(q) || u.email.includes(q)));
  render(
    $('#rows'),
    shown.length === 0
      ? h('tr', {}, h('td', { colspan: 5, class: 'table-empty' }, 'No users match.'))
      : shown.map((u) => {
          const advises = u.role === 'advisor' ? studentsOf(state.users, u.email).length : 0;
          return h(
            'tr',
            {},
            h('td', { class: 'cell-title' }, u.name, u.email === me && h('span', { class: 'tag-yellow', style: { marginLeft: '8px' } }, 'You'), u.role === 'advisor' && h('span', { class: 'tiny muted', style: { display: 'block' } }, plural(advises, 'student'))),
            h('td', { class: 'muted' }, u.email),
            h(
              'td',
              {},
              h(
                'select',
                {
                  class: 'select select-sm',
                  'aria-label': `Role for ${u.name}`,
                  onChange: (e) => apply(store.changeRole(u.email, e.target.value), `${u.name} is now ${e.target.value === 'student' ? 'a' : 'an'} ${ROLE_LABELS[e.target.value].toLowerCase()}.`),
                },
                ROLES.map((r) => h('option', { value: r, selected: r === u.role }, ROLE_LABELS[r])),
              ),
            ),
            h(
              'td',
              {},
              u.role === 'student'
                ? h(
                    'select',
                    {
                      class: 'select select-sm',
                      'aria-label': `Advisor for ${u.name}`,
                      onChange: (e) => apply(store.assignAdvisor(u.email, e.target.value), `${u.name} is now assigned to ${state.users[e.target.value]?.name}.`),
                    },
                    advisorList.map((a) => h('option', { value: a.email, selected: a.email === u.advisorEmail }, a.name)),
                  )
                : h('span', { class: 'muted' }, '—'),
            ),
            h(
              'td',
              { class: 'cell-action' },
              button({
                variant: 'ghost',
                size: 'sm',
                icon: 'trash-2',
                label: 'Remove',
                'aria-label': `Remove ${u.name}`,
                onClick: async () => {
                  const ok = await confirmDialog({ title: `Remove ${u.name}?`, description: `${u.email} won’t be able to sign in as ${ROLE_LABELS[u.role].toLowerCase()} any more. Their saved plan, if any, isn’t deleted.`, confirmLabel: 'Remove user', danger: true });
                  if (ok) apply(store.removeUser(u.email), `${u.name} was removed.`);
                },
              }),
            ),
          );
        }),
  );
}

const initial = startPage({ role: 'admin', title: 'Users & roles' });
if (initial) {
  $('#add-user').addEventListener('click', openAddUser);
  $('#query').addEventListener('input', (e) => {
    ui.query = e.target.value;
    draw(store.getState());
  });
  $('#role-filter').addEventListener('change', (e) => {
    ui.role = e.target.value;
    draw(store.getState());
  });
  draw(initial);
  store.subscribe((s) => keepFocus(() => draw(s)));
}
