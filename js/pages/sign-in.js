/*
  Sign-in: enter a Kent State email, then pick a workspace. A saved student
  plan can be continued (with the email it belongs to) or replaced.
  ?role=student|advisor|admin and ?major= come from the landing page.
*/
import { store } from '../store.js';
import { kentEmailError, normalizeEmail } from '../domain/email.js';
import { firstName } from '../lib/format.js';
import { $, $$ } from '../ui/dom.js';
import { confirmDialog } from '../ui/dialog.js';
import { disclaimer } from '../ui/parts.js';
import { startPublicPage } from '../ui/shell.js';

startPublicPage();

const params = new URLSearchParams(location.search);
const major = params.get('major');
const emailInput = $('#email');
const errorBox = $('#email-error');
const plan = store.getState().plan;

emailInput.value = store.getState().session?.email ?? plan?.email ?? '';

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = !message;
  emailInput.setAttribute('aria-invalid', message ? 'true' : 'false');
  emailInput.setAttribute('aria-describedby', message ? 'email-error email-hint' : 'email-hint');
  if (message) emailInput.focus();
}
emailInput.addEventListener('input', () => {
  if (!errorBox.hidden) showError('');
});

/** Signs in with the typed email, or shows why it can't. */
function signIn(role) {
  const result = store.signIn(role, emailInput.value);
  if (!result.ok) showError(result.message);
  return result.ok;
}

const go = (role, to) => {
  if (signIn(role)) location.href = to;
};
const setupUrl = `setup.html${major ? `?major=${encodeURIComponent(major)}` : ''}`;

$('#student-new').hidden = Boolean(plan);
$('#student-back').hidden = !plan;
if (plan) {
  $('#plan-owner').textContent = plan.name;
  $('#continue').textContent = `Continue as ${firstName(plan.name)}`;
}

$('#new-plan').addEventListener('click', () => go('student', setupUrl));
$('#sample').addEventListener('click', () => {
  if (!signIn('student')) return;
  store.loadSampleStudent();
  location.href = 'overview.html';
});
$('#continue').addEventListener('click', () => {
  const error = kentEmailError(emailInput.value);
  if (error) return showError(error);
  // The saved plan belongs to one student's email.
  if (plan.email && normalizeEmail(emailInput.value) !== plan.email) {
    return showError(`${firstName(plan.name)}’s plan belongs to ${plan.email}. Sign in with that email, or start a new plan.`);
  }
  go('student', 'overview.html');
});
$('#replace').addEventListener('click', async () => {
  const error = kentEmailError(emailInput.value);
  if (error) return showError(error);
  const ok = await confirmDialog({
    title: 'Start a new plan?',
    description: `This replaces ${firstName(plan.name)}’s saved plan in this browser. It can’t be undone.`,
    confirmLabel: 'Replace it',
    cancelLabel: 'Keep my plan',
    danger: true,
  });
  if (!ok) return;
  // Sign in first: a refused email must not cost the student their saved plan.
  if (!signIn('student')) return;
  store.startOver();
  location.href = setupUrl;
});
for (const btn of $$('[data-open-role]')) btn.addEventListener('click', () => go(btn.dataset.openRole, `${btn.dataset.openRole}.html`));
for (const el of $$('[data-disclaimer]')) el.replaceWith(disclaimer());
for (const btn of $$('[data-fill]'))
  btn.addEventListener('click', () => {
    emailInput.value = btn.dataset.fill;
    showError('');
    emailInput.focus();
  });

if (params.get('role')) emailInput.focus();
