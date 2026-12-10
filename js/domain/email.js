/*
  Kent State email addresses. Students, advisors and staff all sign in with a
  @kent.edu address, so PATHWAY accepts nothing else.
*/

/** The address in a consistent form: trimmed and lowercase. */
export const normalizeEmail = (email) => String(email ?? '').trim().toLowerCase();

const KENT_EMAIL = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?@kent\.edu$/;

/** True only for name@kent.edu (no other domains, subdomains or look-alikes). */
export function isKentEmail(email) {
  const e = normalizeEmail(email);
  return KENT_EMAIL.test(e) && !e.includes('..');
}

/** A short, specific message explaining what's wrong, or null when the address is fine. */
export function kentEmailError(email) {
  const e = normalizeEmail(email);
  if (!e) return 'Enter your Kent State email.';
  if (/\s/.test(e)) return 'An email address can’t contain spaces.';
  if (!e.includes('@')) return 'Include the @kent.edu part, for example jdoe12@kent.edu.';
  const [local, ...rest] = e.split('@');
  const domain = rest.join('@');
  if (rest.length > 1) return 'An email address has only one @.';
  if (!local) return 'Add your Kent username before @kent.edu.';
  if (domain !== 'kent.edu') return 'Use your Kent State email, ending in @kent.edu.';
  if (!isKentEmail(e)) return 'That doesn’t look like a Kent email. Use letters, numbers, dots, dashes or underscores before @kent.edu.';
  return null;
}
