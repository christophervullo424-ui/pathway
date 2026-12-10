/* Landing page: start buttons, the majors list and the preview ring. */
import { store } from '../store.js';
import { MAJORS } from '../data/majors.js';
import { $, $$, h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { disclaimer, progressRing } from '../ui/parts.js';
import { startPublicPage } from '../ui/shell.js';

const hasPlan = () => store.getState().plan !== null;

const signedInAs = (role) => store.getState().session?.role === role;

/** Everyone signs in with a Kent email first, unless this tab already has. */
function start(majorId) {
  if (!signedInAs('student')) {
    location.href = `sign-in.html?role=student${majorId ? `&major=${encodeURIComponent(majorId)}` : ''}`;
    return;
  }
  location.href = hasPlan() ? 'overview.html' : `setup.html${majorId ? `?major=${encodeURIComponent(majorId)}` : ''}`;
}

function sample() {
  if (!signedInAs('student')) {
    location.href = 'sign-in.html?role=student';
    return;
  }
  if (!hasPlan()) store.loadSampleStudent();
  location.href = 'overview.html';
}

function openRole(role) {
  location.href = signedInAs(role) ? `${role}.html` : `sign-in.html?role=${role}`;
}

startPublicPage();

for (const btn of $$('[data-start]')) {
  const text = btn.querySelector('span') ?? btn;
  text.textContent = hasPlan() ? btn.dataset.labelBack : btn.dataset.labelNew;
  btn.addEventListener('click', () => start());
}
for (const btn of $$('[data-sample]')) {
  btn.hidden = hasPlan();
  btn.addEventListener('click', sample);
}
for (const btn of $$('[data-open-role]')) btn.addEventListener('click', () => openRole(btn.dataset.openRole));

$('#major-grid').replaceChildren(
  ...MAJORS.map((m) =>
    h(
      'li',
      {},
      h(
        'button',
        { type: 'button', class: 'major-card', onClick: () => start(m.id) },
        h('span', { class: 'tile-icon is-yellow' }, icon('graduation-cap', 'icon-lg')),
        h('span', { class: 'grow' }, h('span', { class: 'major-card-name' }, `${m.name} `, h('small', {}, m.degree)), h('span', { class: 'major-card-line' }, m.tagline)),
        icon('arrow-right', 'icon-sm'),
      ),
    ),
  ),
);

for (const el of $$('[data-ring]')) el.replaceWith(progressRing({ value: Number(el.dataset.ring), label: el.dataset.ringLabel, size: 92, stroke: 8 }));
for (const el of $$('[data-disclaimer]')) el.replaceWith(disclaimer());
