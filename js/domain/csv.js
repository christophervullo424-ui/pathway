function cell(value) {
  if (value === undefined || value === null)
    return '';
  let s = String(value);
  // Stop spreadsheets from running a cell as a formula.
  if (typeof value === 'string' && /^[=+\-@]/.test(s))
    s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCsv(rows, columns) {
  const header = columns.map((c) => cell(c.label)).join(',');
  const body = rows.map((row) => columns.map((c) => cell(row[c.key])).join(','));
  return [header, ...body].join('\n');
}
