/* Dates from the API are plain text in Bangladesh time ("2026-12-12" or "2026-12-12 09:00:00"),
   so they are formatted as UTC to avoid any shift. */
const asDate = (value) => new Date(`${value.slice(0, 10)}T00:00:00Z`);
const format = (value, options) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(asDate(value));

export const formatDate = (value) => format(value, { day: 'numeric', month: 'short', year: 'numeric' });
export const formatDay = (value) => format(value, { weekday: 'short', day: 'numeric', month: 'short' });
export const formatLongDay = (value) => format(value, { weekday: 'long', day: 'numeric', month: 'long' });
export const dayNumber = (value) => format(value, { day: '2-digit' });
export const monthName = (value) => format(value, { month: 'short' }).slice(0, 3).toUpperCase();
export const formatTime = (value) => value.slice(11, 16);
export const formatDateTime = (value) => `${formatDate(value)}, ${formatTime(value)}`;

export function formatDateRange(start, end) {
  if (start === end) return formatDate(start);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${Number(start.slice(8, 10))}–${formatDate(end)}`;
  return `${formatDate(start)} – ${formatDate(end)}`;
}

/** Today in Bangladesh, as "2026-12-12". */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());

/** Now in Bangladesh, as "2026-12-12 09:00:00" (can be compared with times from the API). */
export const now = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Dhaka', dateStyle: 'short', timeStyle: 'medium' }).format(new Date());

/** "2026-12-12 09:00:00" for <input type="datetime-local"> */
export const toInputDateTime = (value) => (value ? value.slice(0, 16).replace(' ', 'T') : '');

/** Every day from start to end. */
export function daysBetween(start, end) {
  const days = [];
  for (const date = asDate(start); days.length < 60; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.toISOString().slice(0, 10);
    if (day > end) break;
    days.push(day);
  }
  return days;
}

export const percent = (part, whole) => (whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0);
export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** "Nafisa Rahman" -> "NR" */
export const initials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .map((word) => [...word][0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/** For people to read. Check-in uses the secret token inside the QR code. */
export const ticketCode = (registrationId, startDate) => `AYJ-${startDate.slice(0, 4)}-${String(registrationId).padStart(4, '0')}`;
