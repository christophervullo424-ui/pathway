const ORDER = { Spring: 0, Summer: 1, Fall: 2 };
export const SEASONS = ['Spring', 'Summer', 'Fall'];
export function termLabel(t) {
  return `${t.season} ${t.year}`;
}
export function termId(t) {
  return `${t.year}-${t.season.toLowerCase()}`;
}
export function parseTermId(id) {
  const m = /^(\d{4})-(spring|summer|fall)$/.exec(id);
  if (!m)
    return null;
  const season = (m[2][0].toUpperCase() + m[2].slice(1));
  return { season, year: Number(m[1]) };
}
export function compareTerms(a, b) {
  return a.year - b.year || ORDER[a.season] - ORDER[b.season];
}
export function sameTerm(a, b) {
  return compareTerms(a, b) === 0;
}
export function nextTerm(t, includeSummer = false) {
  if (t.season === 'Spring')
    return includeSummer ? { season: 'Summer', year: t.year } : { season: 'Fall', year: t.year };
  if (t.season === 'Summer')
    return { season: 'Fall', year: t.year };
  return { season: 'Spring', year: t.year + 1 };
}
export function previousTerm(t) {
  if (t.season === 'Fall')
    return { season: 'Spring', year: t.year };
  if (t.season === 'Summer')
    return { season: 'Spring', year: t.year };
  return { season: 'Fall', year: t.year - 1 };
}
/** Spring runs January–May, Summer June–July, Fall August–December. */
export function currentTerm(today) {
  const month = today.getMonth();
  const year = today.getFullYear();
  if (month <= 4)
    return { season: 'Spring', year };
  if (month <= 6)
    return { season: 'Summer', year };
  return { season: 'Fall', year };
}
/** The next Fall or Spring term after the one in session. */
export function upcomingTerm(today) {
  return nextTerm(currentTerm(today));
}
