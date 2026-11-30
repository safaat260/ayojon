import { pool } from '../../db/pool.js';
import { searchPeople, ticketCode } from '../../utils/search.js';
import { getEventStats } from '../events/events.service.js';
import { phoneText, toCsv } from './csv.js';

export const PAGE_SIZE = 20;

/** Session titles of these registrations: Map(registration id -> titles in order of time) */
async function sessionTitles(registrationIds) {
  const titles = new Map(registrationIds.map((id) => [id, []]));
  if (!registrationIds.length) return titles;
  const [rows] = await pool.query(
    `SELECT rs.registration_id, s.title FROM registration_sessions rs JOIN sessions s ON s.id = rs.session_id
     WHERE rs.registration_id IN (?) ORDER BY s.start_time, s.id`,
    [registrationIds],
  );
  for (const row of rows) titles.get(row.registration_id).push(row.title);
  return titles;
}

/** filters: { q, sessionId, checkedIn: 'yes' | 'no', page } */
export async function listAttendees(event, filters) {
  const conditions = ["r.event_id = ? AND r.status = 'registered'"];
  const values = [event.id];
  if (filters.q) {
    const search = searchPeople(filters.q);
    conditions.push(search.sql);
    values.push(...search.values);
  }
  if (filters.sessionId) {
    conditions.push('EXISTS (SELECT 1 FROM registration_sessions rs WHERE rs.registration_id = r.id AND rs.session_id = ?)');
    values.push(filters.sessionId);
  }
  if (filters.checkedIn) conditions.push(`r.checked_in_at IS ${filters.checkedIn === 'yes' ? 'NOT ' : ''}NULL`);

  const from = `FROM registrations r JOIN users u ON u.id = r.user_id WHERE ${conditions.join(' AND ')}`;
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${from}`, values);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  const [rows] = await pool.query(
    `SELECT r.id, u.name, u.email, u.phone, r.created_at, r.checked_in_at ${from} ORDER BY u.name, r.id LIMIT ? OFFSET ?`,
    [...values, PAGE_SIZE, (page - 1) * PAGE_SIZE],
  );
  const titles = await sessionTitles(rows.map((row) => row.id));
  const [[summary]] = await pool.execute(
    `SELECT COALESCE(SUM(status = 'registered'), 0) AS registered,
       COALESCE(SUM(status = 'registered' AND checked_in_at IS NOT NULL), 0) AS checked_in,
       COALESCE(SUM(status = 'cancelled'), 0) AS cancelled
     FROM registrations WHERE event_id = ?`,
    [event.id],
  );
  return {
    attendees: rows.map((row) => ({ ...row, code: ticketCode(row.id, event.start_date), sessions: titles.get(row.id) })),
    total,
    page,
    pages,
    pageSize: PAGE_SIZE,
    summary: { registered: Number(summary.registered), checked_in: Number(summary.checked_in), cancelled: Number(summary.cancelled) },
  };
}

const minutes = (value) => (value ? value.slice(0, 16) : '');

export async function attendeesCsv(event) {
  const [rows] = await pool.execute(
    `SELECT r.id, u.name, u.email, u.phone, r.created_at, r.checked_in_at, v.name AS volunteer
     FROM registrations r JOIN users u ON u.id = r.user_id LEFT JOIN users v ON v.id = r.checked_in_by
     WHERE r.event_id = ? AND r.status = 'registered' ORDER BY u.name, r.id`,
    [event.id],
  );
  const titles = await sessionTitles(rows.map((row) => row.id));
  return toCsv([
    ['Ticket', 'Name', 'Email', 'Phone', 'Sessions', 'Registered at', 'Checked in', 'Checked in at', 'Checked in by'],
    ...rows.map((r) => [
      ticketCode(r.id, event.start_date),
      r.name,
      r.email,
      phoneText(r.phone),
      titles.get(r.id).join('; '),
      minutes(r.created_at),
      r.checked_in_at ? 'Yes' : 'No',
      minutes(r.checked_in_at),
      r.volunteer,
    ]),
  ]);
}

export async function scheduleCsv(event) {
  const { sessions } = await getEventStats(event);
  const [details] = await pool.execute(
    'SELECT s.id, s.speaker, ro.name AS room FROM sessions s JOIN rooms ro ON ro.id = s.room_id WHERE s.event_id = ?',
    [event.id],
  );
  return toCsv([
    ['Date', 'Start', 'End', 'Session', 'Speaker', 'Room', 'Seat limit', 'Registered', 'Seats left', 'Arrived at venue'],
    ...sessions.map((s) => {
      const { speaker, room } = details.find((d) => d.id === s.id);
      return [
        s.start_time.slice(0, 10),
        s.start_time.slice(11, 16),
        s.end_time.slice(11, 16),
        s.title,
        speaker,
        room,
        s.seat_limit,
        s.taken,
        Math.max(0, s.seat_limit - s.taken),
        s.checked_in,
      ];
    }),
  ]);
}
