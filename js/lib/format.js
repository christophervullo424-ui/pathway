export function courseSlug(code) {
  return code.trim().replace(/\s+/g, '-');
}
export function codeFromSlug(slug) {
  let text = slug;
  try {
    text = decodeURIComponent(slug);
  }
  catch {
    /* Already decoded; a stray % is just text. */
  }
  return text.replace(/-/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
}
/** The course page for a code, e.g. course.html?code=MKTG-35030 */
export function coursePath(code) {
  return `course.html?code=${encodeURIComponent(courseSlug(code))}`;
}
export function initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0)
    return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}
export function firstName(name) {
  return name.trim().split(/\s+/)[0] || name;
}
const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export function formatDate(iso) {
  if (!iso)
    return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dateFmt.format(d);
}
export function formatDateTime(iso) {
  if (!iso)
    return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dateTimeFmt.format(d);
}
export function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
