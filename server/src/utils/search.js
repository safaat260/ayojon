import { normalizePhone } from '../modules/auth/auth.schema.js';

const like = (text) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

/** SQL condition and values that search people (alias u) and registrations (alias r). */
export function searchPeople(text) {
  const conditions = ['u.name LIKE ?', 'u.email LIKE ?'];
  const values = [like(text), like(text)];
  // also finds "+880 1712-345678" and "01712-345678"
  const phone = /^[+\d\s()-]+$/.test(text) ? normalizePhone(text) : '';
  if (phone.length >= 3) {
    conditions.push('u.phone LIKE ?');
    values.push(like(phone));
  }
  const code = text.match(/^AYJ-\d{4}-(\d{1,9})$/i);
  if (code) {
    conditions.push('r.id = ?');
    values.push(Number(code[1]));
  }
  return { sql: `(${conditions.join(' OR ')})`, values };
}

/** Same code as on the ticket of the attendee. */
export const ticketCode = (registrationId, startDate) => `AYJ-${startDate.slice(0, 4)}-${String(registrationId).padStart(4, '0')}`;
