function cell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  // a spreadsheet would run these as a formula
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The BOM at the start makes Excel read Bangla names correctly. */
export const toCsv = (rows) => `﻿${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;

/** With the hyphen a spreadsheet keeps the first zero: 01712-345678 */
export const phoneText = (phone) => phone.replace(/^(\d{5})(\d{6})$/, '$1-$2');
