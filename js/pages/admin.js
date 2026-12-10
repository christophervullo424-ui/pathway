/* Curriculum catalog: edit courses as drafts, then publish them to students. */
import { store } from '../store.js';
import { describePrereqs } from '../domain/prereqs.js';
import { findPrereqCycle, formatPrereqText, parsePrereqText } from '../domain/prereqText.js';
import { KCORE_LABELS } from '../domain/progress.js';
import { plural } from '../lib/format.js';
import { $, button, h, keepFocus, render } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { confirmDialog, openDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { pill } from '../ui/parts.js';
import { startPage } from '../ui/shell.js';
import { subjectName } from './student-common.js';
import { checkCsvImport, CSV_MAX_BYTES, CSV_TEMPLATE } from '../domain/csvImport.js';
import { downloadText } from '../lib/download.js';

const STANDINGS = [
  ['', 'None'],
  ['sophomore', 'Sophomore (30+ credits)'],
  ['junior', 'Junior (60+ credits)'],
  ['senior', 'Senior (90+ credits)'],
];
const ui = { query: '', dept: 'all' };

function rowsOf(state) {
  const merged = state.catalog.map((c) => state.drafts[c.code] ?? c);
  const added = Object.values(state.drafts).filter((d) => !state.catalog.some((c) => c.code === d.code));
  return [...added, ...merged];
}

function fieldBox(label, control, { error, hint, id } = {}) {
  return h(
    'div',
    { class: 'field' },
    h('label', { class: 'field-label', for: id }, label),
    control,
    error && h('p', { id: `${id}-error`, class: 'field-error' }, error),
    hint && h('p', { id: `${id}-hint`, class: 'field-hint' }, hint),
  );
}

/** The course editor, as a panel on the right. code null means a new course. */
function openEditor(code) {
  const state = store.getState();
  const isNew = code === null;
  const original = isNew ? undefined : state.drafts[code] ?? state.catalog.find((c) => c.code === code);
  const form = {
    code: original?.code ?? '',
    title: original?.title ?? '',
    credits: String(original?.credits ?? 3),
    prereqs: formatPrereqText(original?.prereq?.courses ?? []),
    standing: original?.prereq?.standing ?? '',
    kcore: original?.kcore ?? '',
    visible: original?.visible ?? true,
  };
  let errors = {};
  const body = h('form', { class: 'stack', style: { '--gap': '20px' }, novalidate: true });

  const input = (key, props = {}) =>
    h('input', {
      id: `ed-${key}`,
      class: 'input',
      value: form[key],
      'aria-invalid': errors[key] ? 'true' : undefined,
      'aria-describedby': [errors[key] && `ed-${key}-error`, props.hint && `ed-${key}-hint`].filter(Boolean).join(' ') || undefined,
      onInput: (e) => (form[key] = e.target.value),
      ...props,
      hint: undefined,
    });

  function draw() {
    render(
      body,
      isNew && fieldBox('Course code', input('code', { placeholder: 'e.g. MKTG 45099', autocapitalize: 'characters' }), { error: errors.code, id: 'ed-code' }),
      fieldBox('Title', input('title'), { error: errors.title, id: 'ed-title' }),
      h(
        'div',
        { class: 'form-grid-2' },
        fieldBox('Credit hours', input('credits', { type: 'number', inputmode: 'numeric', min: 1, max: 6 }), { error: errors.credits, id: 'ed-credits' }),
        fieldBox(
          'Class standing',
          h(
            'select',
            { id: 'ed-standing', class: 'select', onChange: (e) => (form.standing = e.target.value) },
            STANDINGS.map(([v, l]) => h('option', { value: v, selected: v === form.standing }, l)),
          ),
          { id: 'ed-standing' },
        ),
      ),
      fieldBox('Prerequisite courses', input('prereqs', { placeholder: 'e.g. ACCT 23020 (C), BA 24056 or MATH 11012', hint: true }), {
        error: errors.prereqs,
        hint: 'Separate requirements with commas. Use “or” for alternatives and (C) for a minimum grade. Major, GPA and approval rules from Kent’s catalog are kept.',
        id: 'ed-prereqs',
      }),
      fieldBox(
        'Kent Core category',
        h(
          'select',
          { id: 'ed-kcore', class: 'select', onChange: (e) => (form.kcore = e.target.value) },
          h('option', { value: '' }, 'Not a Kent Core course'),
          Object.entries(KCORE_LABELS).map(([k, l]) => h('option', { value: k, selected: k === form.kcore }, l)),
        ),
        { id: 'ed-kcore' },
      ),
      h(
        'label',
        { class: 'visible-box' },
        h('input', { type: 'checkbox', checked: form.visible, onChange: (e) => (form.visible = e.target.checked) }),
        h('span', {}, h('span', { class: 'visible-title' }, 'Visible to students'), h('span', { class: 'tiny muted', style: { display: 'block' } }, 'Hidden courses stay in plans that already include them, but can’t be added again.')),
      ),
      h('button', { type: 'submit', class: 'sr-only', tabindex: -1 }, 'Save'),
    );
  }

  let close;
  function save() {
    const current = store.getState();
    const e = {};
    const finalCode = isNew ? form.code.trim().toUpperCase().replace(/^([A-Z]{2,4})\s*(\d{5})$/, '$1 $2') : original.code;
    const known = new Set([...current.catalog.map((c) => c.code), ...Object.keys(current.drafts)]);
    if (isNew) {
      if (!/^[A-Z]{2,4} \d{5}$/.test(finalCode)) e.code = 'Use a code like MKTG 45099: 2–4 letters, a space, then 5 digits.';
      else if (known.has(finalCode)) e.code = 'That code is already in the catalog.';
    }
    if (!form.title.trim()) e.title = 'Enter a course title.';
    const credits = Number(form.credits);
    if (!Number.isInteger(credits) || credits < 1 || credits > 6) e.credits = 'Credits must be a whole number between 1 and 6.';
    const parsed = parsePrereqText(form.prereqs, known, finalCode);
    if (parsed.error) e.prereqs = parsed.error;
    else {
      const withDrafts = [...current.catalog.map((c) => current.drafts[c.code] ?? c), ...Object.values(current.drafts).filter((d) => !current.catalog.some((c) => c.code === d.code))];
      const loop = findPrereqCycle(withDrafts, finalCode, parsed.prerequisites);
      if (loop) e.prereqs = `That makes a loop: ${loop.join(' needs ')}. No student could ever take these courses.`;
    }
    errors = e;
    if (Object.keys(e).length) {
      draw();
      body.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    const keep = { ...(original?.prereq ?? {}) };
    delete keep.courses;
    delete keep.standing;
    const prereq = { ...keep, ...(parsed.prerequisites.length ? { courses: parsed.prerequisites } : {}), ...(form.standing ? { standing: form.standing } : {}) };
    const course = {
      ...(original ?? {}),
      code: finalCode,
      title: form.title.trim(),
      credits,
      visible: form.visible,
    };
    if (Object.keys(prereq).length) course.prereq = prereq;
    else delete course.prereq;
    if (form.kcore) course.kcore = form.kcore;
    else delete course.kcore;
    const saved = store.saveDraft(course);
    if (!saved.ok) {
      toast(saved.message, 'warn');
      return;
    }
    toast(`${finalCode} saved as a draft. Publish to share it with students.`);
    close();
  }

  body.addEventListener('submit', (e) => {
    e.preventDefault();
    save();
  });
  draw();
  ({ close } = openDialog({
    title: isNew ? 'New course' : `Edit ${original.code}`,
    description: isNew ? 'Saved as a draft until you publish.' : original.title,
    class: 'is-side',
    body,
    footer: (closeFn) => [
      !isNew &&
        store.getState().drafts[original.code] &&
        button({
          variant: 'ghost',
          icon: 'undo-2',
          label: 'Discard draft',
          class: 'push-left',
          onClick: () => {
            store.discardDraft(original.code);
            toast(`Draft for ${original.code} discarded.`);
            closeFn();
          },
        }),
      button({ variant: 'secondary', label: 'Cancel', onClick: () => closeFn() }),
      button({ label: 'Save draft', onClick: save }),
    ],
  }));
}

function draw(state) {
  const rows = rowsOf(state);
  const drafts = Object.values(state.drafts);
  const isNew = (code) => !state.catalog.some((c) => c.code === code);
  const box = $('#unpublished');
  box.classList.toggle('has-drafts', drafts.length > 0);
  render(
    box,
    h(
      'div',
      { class: 'grow' },
      h('h2', { id: 'unpub-h', class: 'label-caps' }, 'Unpublished changes'),
      drafts.length
        ? [
            h('p', { class: 'unpub-count' }, plural(drafts.length, 'unpublished change')),
            h('ul', { class: 'draft-chips' }, drafts.map((d) => h('li', {}, h('button', { type: 'button', 'aria-label': `Edit draft ${d.code}`, onClick: () => openEditor(d.code) }, d.code)))),
          ]
        : h('p', { class: 'row mt-1', style: { '--gap': '8px', fontSize: '15px' } }, icon('circle-check', 'icon-sm is-ok-icon'), 'Everything is published. Students see the catalog as it is.'),
    ),
    button({
      variant: 'accent',
      icon: 'cloud-upload',
      label: 'Publish changes',
      id: 'publish',
      disabled: drafts.length === 0,
      onClick: async () => {
        const list = Object.values(store.getState().drafts);
        const ok = await confirmDialog({
          title: `Publish ${plural(list.length, 'change')}?`,
          description: 'Students see these right away in their plans and the course library. Each change is recorded in the audit log.',
          confirmLabel: 'Publish to students',
          body: h(
            'ul',
            { class: 'publish-list' },
            list.map((d) => h('li', {}, h('span', {}, h('strong', {}, d.code), ` · ${d.title}`), h('span', {}, isNew(d.code) ? 'New' : !d.visible ? 'Hidden' : 'Edited'))),
          ),
        });
        if (!ok) return;
        store.publishDrafts();
        toast(`Published ${plural(list.length, 'change')} to students.`);
      },
    }),
  );

  const depts = [...new Set(rows.map((r) => r.code.split(' ')[0]))].sort();
  const deptSel = $('#dept');
  if (deptSel.options.length !== depts.length + 1) {
    render(deptSel, h('option', { value: 'all' }, 'All subjects'), depts.map((d) => h('option', { value: d, selected: d === ui.dept }, `${subjectName(`${d} 0`)} (${d})`)));
  }

  const q = ui.query.trim().toLowerCase();
  const shown = rows.filter(
    (r) => (ui.dept === 'all' || r.code.startsWith(`${ui.dept} `)) && (!q || r.code.toLowerCase().includes(q) || r.code.replace(/\s/g, '').toLowerCase().includes(q.replace(/\s/g, '')) || r.title.toLowerCase().includes(q)),
  );
  render(
    $('#rows'),
    shown.length === 0
      ? h('tr', {}, h('td', { colspan: 7, class: 'table-empty' }, 'No courses match.'))
      : shown.map((c) => {
          const drafted = Boolean(state.drafts[c.code]);
          const pre = describePrereqs(c).join('; ') || 'None';
          return h(
            'tr',
            { class: drafted ? 'is-drafted' : '' },
            h('td', { class: 'cell-code' }, c.code),
            h('td', { class: 'cell-title' }, c.title),
            h('td', { class: 'hide-sm muted' }, c.credits),
            h('td', { class: 'hide-lg muted cell-pre', title: pre }, pre),
            h('td', { class: 'hide-md muted' }, c.kcore ? KCORE_LABELS[c.kcore] : '—'),
            h('td', {}, drafted ? pill('edited', isNew(c.code) ? 'New' : 'Edited') : c.visible ? pill('published') : pill('hidden')),
            h('td', { class: 'cell-action' }, button({ variant: 'quiet', size: 'sm', icon: 'pencil', label: 'Edit', 'aria-label': `Edit ${c.code}`, onClick: () => openEditor(c.code) })),
          );
        }),
  );
}

/** "Import courses from CSV": choose a file, see every row checked, import the clean ones as drafts. */
function openImport() {
  let checked = null;
  const preview = h('div', { class: 'import-preview', 'aria-live': 'polite' });
  const fileInput = h('input', { id: 'csv-file', type: 'file', accept: '.csv,text/csv', class: 'file-input' });
  let importBtn;

  function show(result) {
    checked = result;
    const good = result.rows?.filter((r) => r.course) ?? [];
    if (importBtn) {
      importBtn.disabled = good.length === 0;
      importBtn.lastChild.textContent = good.length ? `Import ${plural(good.length, 'course')} as drafts` : 'Import';
    }
    if (result.error) return render(preview, h('p', { class: 'callout callout-problem' }, icon('circle-alert', 'icon-sm'), h('span', {}, result.error)));
    const bad = result.rows.length - good.length;
    render(
      preview,
      h('p', { class: `callout ${bad ? 'callout-warn' : 'callout-ok'}` }, icon(bad ? 'triangle-alert' : 'circle-check', 'icon-sm'), h('span', {}, `${plural(good.length, 'course')} ready to import${bad ? `, ${plural(bad, 'row')} with problems (they won’t be imported)` : ''}.`)),
      h(
        'div',
        { class: 'table-card table-scroll mt-3' },
        h(
          'table',
          { class: 'data-table' },
          h('caption', { class: 'sr-only' }, 'Rows in the file'),
          h('thead', {}, h('tr', {}, ['Line', 'Code', 'Title', 'Result'].map((t) => h('th', { scope: 'col' }, t)))),
          h(
            'tbody',
            {},
            result.rows.map((r) =>
              h(
                'tr',
                { class: r.course ? '' : 'is-error' },
                h('td', { class: 'muted' }, r.line),
                h('td', { class: 'cell-code' }, r.code || '—'),
                h('td', {}, r.title || '—'),
                h('td', {}, r.course ? pill(r.action === 'update' ? 'edited' : 'published', r.action === 'update' ? 'Updates course' : 'New course') : h('ul', { class: 'import-errors' }, r.errors.map((e) => h('li', {}, e)))),
              ),
            ),
          ),
        ),
      ),
    );
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    if (file.size > CSV_MAX_BYTES) return show({ error: 'That file is larger than 1 MB. Split it into smaller files.' });
    const text = await file.text();
    const current = store.getState();
    const withDrafts = [...current.catalog.map((c) => current.drafts[c.code] ?? c), ...Object.values(current.drafts).filter((d) => !current.catalog.some((c) => c.code === d.code))];
    show(checkCsvImport(text, withDrafts));
  });

  openDialog({
    title: 'Import courses from CSV',
    description: 'Columns: code, title, credits, and optionally prerequisites, standing, kent_core and visible. Every row is checked; clean rows become drafts you can review before publishing.',
    size: 'lg',
    body: h(
      'div',
      { class: 'stack', style: { '--gap': '16px' } },
      h(
        'div',
        { class: 'row' },
        h('label', { for: 'csv-file', class: 'field-label' }, 'CSV file'),
        fileInput,
        button({ variant: 'quiet', size: 'sm', icon: 'download', label: 'Download template', onClick: () => downloadText('pathway-course-template.csv', CSV_TEMPLATE) }),
      ),
      preview,
    ),
    footer: (close) => {
      importBtn = button({
        label: 'Import',
        icon: 'cloud-upload',
        disabled: true,
        onClick: () => {
          const courses = (checked?.rows ?? []).filter((r) => r.course).map((r) => r.course);
          const result = store.importDrafts(courses);
          if (!result.ok) return toast(result.message, 'warn');
          toast(`${plural(result.count, 'course')} imported as drafts. Review them, then publish.`);
          close();
        },
      });
      return [button({ variant: 'ghost', label: 'Cancel', onClick: () => close() }), importBtn];
    },
  });
}

const initial = startPage({ role: 'admin', title: 'Curriculum catalog' });
if (initial) {
  $('#add-course').addEventListener('click', () => openEditor(null));
  $('#import-csv').addEventListener('click', openImport);
  $('#query').addEventListener('input', (e) => {
    ui.query = e.target.value;
    draw(store.getState());
  });
  $('#dept').addEventListener('change', (e) => {
    ui.dept = e.target.value;
    draw(store.getState());
  });
  draw(initial);
  store.subscribe((s) => keepFocus(() => draw(s)));
}
