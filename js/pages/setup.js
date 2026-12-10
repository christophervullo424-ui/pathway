/*
  Setup: choose the school, say who you are, pick a major and (for returning
  students) add finished courses. Only opens when there's no saved plan.
*/
import { store } from '../store.js';
import { MAJORS } from '../data/majors.js';
import { GRADES } from '../domain/grades.js';
import { currentTerm, parseTermId, previousTerm, termId, termLabel } from '../domain/terms.js';
import { $, $$, button, h, render, setTitle } from '../ui/dom.js';
import { hydrateIcons, icon } from '../ui/icons.js';
import { hydrateLogos } from '../ui/logo.js';
import { disclaimer } from '../ui/parts.js';
import { showPendingToast, toast, toastNextPage } from '../ui/toast.js';
import { recentTerms } from './student-common.js';

const state = store.getState();
if (state.session?.role !== 'student') location.replace('sign-in.html');
else if (state.plan) location.replace('overview.html');
else init();

function init() {
  setTitle('Set up your plan');
  hydrateLogos();
  showPendingToast();
  for (const el of $$('[data-disclaimer]')) el.replaceWith(disclaimer());
  $('#sign-out').addEventListener('click', () => {
    store.signOut();
    location.href = 'index.html';
  });

  const params = new URLSearchParams(location.search);
  const today = new Date();
  const terms = recentTerms(today, 20);
  const defaultTerm = termId(previousTerm(currentTerm(today)));
  const form = {
    step: 0,
    school: 'kent-state',
    name: '',
    type: null,
    majorId: MAJORS.some((m) => m.id === params.get('major')) ? params.get('major') : null,
    picked: [],
    later: false,
    query: '',
    errors: {},
  };
  const total = () => (form.type === 'returning' ? 3 : 2);
  const visibleCatalog = store.getState().catalog.filter((c) => c.visible);
  const titleOf = (code) => visibleCatalog.find((c) => c.code === code)?.title ?? '';

  const radioCard = ({ name, value, checked, title, body, iconName, onSelect }) =>
    h(
      'label',
      { class: 'radio-card' },
      h('input', { type: 'radio', name, value, checked, onChange: onSelect }),
      iconName && h('span', { class: 'tile-icon' }, icon(iconName, 'icon-lg')),
      h('span', { class: 'grow' }, h('span', { class: 'radio-card-title' }, title), body && h('span', { class: 'radio-card-body' }, body)),
      h('span', { class: 'radio-dot', 'aria-hidden': 'true' }),
    );

  function frame({ eyebrow, title, desc, wide = false }) {
    $('#eyebrow').textContent = eyebrow;
    $('#title').textContent = title;
    $('#desc').textContent = desc;
    $('#frame').classList.toggle('is-wide', wide);
    const steps = $('#steps');
    steps.hidden = form.step === 0;
    if (form.step > 0) {
      $('#step-text').textContent = `Step ${form.step} of ${total()}`;
      render($('#step-bars'), Array.from({ length: total() }, (_, i) => h('span', { class: i < form.step ? 'is-done' : '' })));
    }
    const last = form.step === total();
    render($('#next'), h('span', {}, form.step === 0 ? 'Continue' : last ? 'Finish setup' : 'Next'), !last && icon('arrow-right', 'icon-sm'));
    render(
      $('#foot-start'),
      form.step === 0
        ? h('p', { class: 'tiny muted' }, 'You can start over any time.')
        : button({ variant: 'ghost', icon: 'arrow-left', label: 'Back', onClick: () => go(form.step - 1) }),
    );
  }

  function schoolStep() {
    frame({ eyebrow: 'Welcome to PATHWAY', title: 'Choose your school', desc: 'Your school decides which course catalog and degree requirements PATHWAY uses.' });
    render(
      $('#content'),
      h(
        'fieldset',
        { class: 'fieldset' },
        h('legend', { class: 'sr-only' }, 'School'),
        radioCard({ name: 'school', value: 'kent-state', checked: true, title: 'Kent State University', body: 'College of Business Administration · B.B.A. programs · 2026–27 catalog', iconName: 'graduation-cap', onSelect: () => (form.school = 'kent-state') }),
      ),
      h('p', { class: 'small muted mt-4' }, 'Kent State is the only school PATHWAY supports right now.'),
    );
  }

  /** Hides a field's error message once the field is filled in, without redrawing the step. */
  function clearError(key, input) {
    if (!form.errors[key]) return;
    delete form.errors[key];
    document.getElementById(`${key}-error`)?.remove();
    if (input) {
      input.removeAttribute('aria-invalid');
      input.setAttribute('aria-describedby', `${key}-hint`);
    }
  }

  function aboutStep() {
    frame({ eyebrow: 'Let’s set up your plan', title: 'Tell us about you', desc: 'Two quick answers decide how PATHWAY starts your plan.' });
    const nameInput = h('input', {
      id: 'name',
      class: 'input',
      style: { maxWidth: '384px' },
      value: form.name,
      autocomplete: 'given-name',
      maxlength: 40,
      placeholder: 'e.g. Jordan',
      'aria-invalid': form.errors.name ? 'true' : undefined,
      'aria-describedby': form.errors.name ? 'name-error name-hint' : 'name-hint',
      onInput: (e) => {
        form.name = e.target.value;
        if (form.name.trim()) clearError('name', e.target);
      },
    });
    render(
      $('#content'),
      h(
        'div',
        { class: 'stack', style: { '--gap': '28px' } },
        h(
          'div',
          { class: 'field' },
          h('label', { class: 'field-label', for: 'name' }, 'First name'),
          nameInput,
          form.errors.name && h('p', { id: 'name-error', class: 'field-error' }, form.errors.name),
          h('p', { id: 'name-hint', class: 'field-hint' }, 'Shown on your plan and to your advisor.'),
        ),
        h(
          'fieldset',
          { class: 'fieldset', 'aria-describedby': form.errors.type ? 'type-error' : undefined },
          h('legend', { class: 'field-label' }, 'Where are you starting?'),
          h(
            'div',
            { class: 'radio-grid' },
            radioCard({ name: 'type', value: 'new', checked: form.type === 'new', iconName: 'sprout', title: 'Just starting out', body: 'No college semesters yet. Your plan starts with an empty first semester.', onSelect: () => ((form.type = 'new'), clearError('type')) }),
            radioCard({ name: 'type', value: 'returning', checked: form.type === 'returning', iconName: 'history', title: 'I’ve already completed semesters', body: 'Returning or transfer student. You’ll add the courses you’ve finished.', onSelect: () => ((form.type = 'returning'), clearError('type')) }),
          ),
          form.errors.type && h('p', { id: 'type-error', class: 'field-error mt-2' }, form.errors.type),
        ),
      ),
    );
    return nameInput;
  }

  function majorStep() {
    frame({ eyebrow: 'Choose your destination', title: 'Pick your major', desc: 'Your major sets every requirement and progress number. You can compare and switch majors later.', wide: true });
    render(
      $('#content'),
      h(
        'fieldset',
        { class: 'fieldset', 'aria-describedby': form.errors.major ? 'major-error' : undefined },
        h('legend', { class: 'sr-only' }, 'Major'),
        h(
          'div',
          { class: 'radio-grid is-two' },
          MAJORS.map((m) => radioCard({ name: 'major', value: m.id, checked: form.majorId === m.id, title: `${m.name} ${m.degree}`, body: m.tagline, onSelect: () => ((form.majorId = m.id), clearError('major')) })),
        ),
        form.errors.major && h('p', { id: 'major-error', class: 'field-error mt-3' }, form.errors.major),
      ),
    );
  }

  function historyStep() {
    frame({
      eyebrow: 'Where you’ve been',
      title: 'Add your completed courses',
      desc: 'Pick the courses you’ve finished, then set the term and grade for each. PATHWAY uses them to count your progress.',
      wide: true,
    });
    const content = $('#content');
    const pickedBox = h('div');
    const results = h('ul', { class: 'pick-list', 'aria-label': 'Catalog courses' });
    const search = h('input', {
      type: 'search',
      class: 'input',
      'aria-label': 'Search courses',
      value: form.query,
      placeholder: 'Search by code or title, e.g. ACCT 23020',
      onInput: (e) => {
        form.query = e.target.value;
        drawResults();
      },
    });
    const body = h('div', { class: 'stack', style: { '--gap': '24px' } }, pickedBox, h('div', {}, h('div', { class: 'search' }, icon('search'), search), results));
    body.hidden = form.later;
    render(
      content,
      h(
        'label',
        { class: 'later-box' },
        h('input', {
          type: 'checkbox',
          checked: form.later,
          onChange: (e) => {
            form.later = e.target.checked;
            body.hidden = form.later;
          },
        }),
        'I’ll add completed courses later',
      ),
      body,
    );

    const toggle = (code) => {
      form.picked = form.picked.some((p) => p.code === code) ? form.picked.filter((p) => p.code !== code) : [...form.picked, { code, term: defaultTerm, grade: 'Unknown' }];
      drawPicked();
      drawResults();
    };

    function drawPicked() {
      if (!form.picked.length) return pickedBox.replaceChildren();
      render(
        pickedBox,
        h('p', { class: 'label-caps', style: { marginBottom: '12px' } }, `Selected · ${form.picked.length}`),
        h(
          'ul',
          { class: 'picked-list' },
          form.picked.map((p) =>
            h(
              'li',
              {},
              h(
                'div',
                { class: 'picked-row', role: 'group', 'aria-label': `${p.code} ${titleOf(p.code)}` },
                h('div', { class: 'grow' }, h('p', {}, p.code), h('p', {}, titleOf(p.code))),
                h('label', { class: 'sr-only', for: `term-${p.code}` }, 'Term'),
                h(
                  'select',
                  { id: `term-${p.code}`, class: 'select picked-term', onChange: (e) => (p.term = e.target.value) },
                  terms.map((t) => h('option', { value: termId(t), selected: termId(t) === p.term }, termLabel(t))),
                ),
                h('label', { class: 'sr-only', for: `grade-${p.code}` }, 'Grade'),
                h('select', { id: `grade-${p.code}`, class: 'select picked-grade', onChange: (e) => (p.grade = e.target.value) }, GRADES.map((g) => h('option', { value: g, selected: g === p.grade }, g))),
                h('button', { type: 'button', class: 'remove-btn', 'aria-label': `Remove ${p.code}`, onClick: () => toggle(p.code) }, icon('trash-2', 'icon-sm')),
              ),
            ),
          ),
        ),
        h(
          'p',
          { class: 'callout callout-info mt-3' },
          icon('info', 'icon-sm'),
          h('span', {}, 'An F earns no credit, and Kent counts your highest grade if you repeat a course. If you’re not sure of a grade, leave it as Unknown. Courses that need a minimum grade will remind you to add it.'),
        ),
      );
    }

    function drawResults() {
      const q = form.query.trim().toLowerCase();
      const compact = q.replace(/\s+/g, '');
      const list = q ? visibleCatalog.filter((c) => c.code.toLowerCase().includes(q) || c.code.replace(' ', '').toLowerCase().includes(compact) || c.title.toLowerCase().includes(q)) : visibleCatalog;
      render(
        results,
        list.length === 0
          ? h('li', { class: 'pick-empty' }, `No courses match “${form.query}”.`)
          : list.map((c) =>
              h(
                'li',
                {},
                h(
                  'label',
                  {},
                  h('input', { type: 'checkbox', checked: form.picked.some((p) => p.code === c.code), onChange: () => toggle(c.code) }),
                  h('span', { class: 'pick-code' }, c.code),
                  h('span', { class: 'pick-title' }, c.title),
                  h('span', { class: 'pick-cr' }, `${c.credits} cr`),
                ),
              ),
            ),
      );
    }
    drawPicked();
    drawResults();
  }

  function go(step, moveFocus = true) {
    form.step = step;
    [schoolStep, aboutStep, majorStep, historyStep][step]();
    if (!moveFocus) return;
    $('#card').scrollIntoView({ block: 'nearest' });
    $('#title').focus({ preventScroll: true });
  }

  function finish() {
    const name = form.name.trim();
    const result = store.completeSetup({ name, majorId: form.majorId, completed: form.later ? [] : form.picked.map((p) => ({ code: p.code, term: parseTermId(p.term), grade: p.grade })) });
    if (!result.ok) {
      toast(result.message, 'warn');
      return;
    }
    toastNextPage(`Welcome to PATHWAY, ${name}. Your plan is ready.`);
    location.href = 'overview.html';
  }

  $('#card').addEventListener('submit', (e) => {
    e.preventDefault();
    if (form.step === 0) return go(1);
    if (form.step === 1) {
      form.errors = {};
      if (!form.name.trim()) form.errors.name = 'Enter your first name.';
      if (!form.type) form.errors.type = 'Choose the option that fits you.';
      if (form.errors.name || form.errors.type) {
        const input = aboutStep();
        (form.errors.name ? input : $('input[name="type"]')).focus();
        return;
      }
      return go(2);
    }
    if (form.step === 2) {
      form.errors = {};
      if (!form.majorId) {
        form.errors.major = 'Choose a major to continue.';
        majorStep();
        $('input[name="major"]').focus();
        return;
      }
      return form.type === 'returning' ? go(3) : finish();
    }
    finish();
  });

  hydrateIcons();
  go(0, false);
}
