/**
 * CSV for exports. Cells that start with = + - @ (or a tab/return) are
 * prefixed with ' so spreadsheet apps don't run them as formulas.
 */

function cell(value) {
  if (value === null || value === undefined) return '';
  let text = Array.isArray(value) ? value.join('; ') : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** columns: [{ header: 'Name', value: (row) => row.name }] */
function toCsv(rows, columns) {
  const lines = [columns.map((column) => cell(column.header)).join(',')];
  for (const row of rows) lines.push(columns.map((column) => cell(column.value(row))).join(','));
  // A byte-order mark so Excel opens UTF-8 (names with accents) correctly.
  return `﻿${lines.join('\r\n')}\r\n`;
}

module.exports = { toCsv, cell };
