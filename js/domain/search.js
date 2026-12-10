/* Course search: matches a code with or without the space ("ACCT23020"), or any part of the title, ignoring case. */
export function matchesQuery(course, query) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return true;
  const compact = q.replace(/\s+/g, '');
  return course.code.toLowerCase().includes(q) || course.code.replace(/\s+/g, '').toLowerCase().includes(compact) || course.title.toLowerCase().includes(q);
}
