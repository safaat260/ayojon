import { pool } from '../../db/pool.js';
import { ApiError } from '../../utils/ApiError.js';
import { searchPeople, ticketCode } from '../../utils/search.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function isAssigned(eventId, user) {
  const [rows] = await pool.execute('SELECT 1 FROM event_volunteers WHERE event_id = ? AND user_id = ?', [eventId, user.id]);
  return rows.length > 0;
}

async function findEvent(eventId) {
  const [[event]] = await pool.execute("SELECT id, title, organizer_id FROM events WHERE id = ? AND status <> 'draft'", [eventId]);
  if (!event) throw new ApiError(404, 'NOT_FOUND', 'This event does not exist.');
  return event;
}

/** Only volunteers who are assigned right now. Returns the event. */
export async function assertAssigned(eventId, user) {
  const event = await findEvent(eventId);
  if (!(await isAssigned(eventId, user))) throw new ApiError(403, 'NOT_ASSIGNED', 'You are not assigned to this event.');
  return event;
}

/** Assigned volunteers, and the organizer of the event. */
export async function assertCanSeeStats(eventId, user) {
  const event = await findEvent(eventId);
  if (event.organizer_id !== user.id && !(await isAssigned(eventId, user))) {
    throw new ApiError(403, 'NOT_ASSIGNED', 'You are not assigned to this event.');
  }
}

export async function getStats(eventId) {
  const [[stats]] = await pool.execute(
    "SELECT COUNT(*) AS registered, COUNT(checked_in_at) AS checkedIn FROM registrations WHERE event_id = ? AND status = 'registered'",
    [eventId],
  );
  return stats;
}

/** What the volunteer sees after a scan. */
async function describeTicket(registrationId, user) {
  const [[row]] = await pool.execute(
    `SELECT r.id, r.status, r.checked_in_at, r.checked_in_by, v.name AS volunteer, u.name, u.email, e.start_date
     FROM registrations r JOIN users u ON u.id = r.user_id JOIN events e ON e.id = r.event_id LEFT JOIN users v ON v.id = r.checked_in_by
     WHERE r.id = ?`,
    [registrationId],
  );
  const [sessions] = await pool.execute(
    `SELECT s.id, s.title, s.start_time, s.end_time, ro.name AS room_name
     FROM registration_sessions rs JOIN sessions s ON s.id = rs.session_id JOIN rooms ro ON ro.id = s.room_id
     WHERE rs.registration_id = ? ORDER BY s.start_time, s.id`,
    [registrationId],
  );
  return {
    id: row.id,
    code: ticketCode(row.id, row.start_date),
    status: row.status,
    attendee: { name: row.name, email: row.email },
    checked_in_at: row.checked_in_at,
    checked_in_by: row.volunteer,
    by_me: row.checked_in_by === user.id,
    sessions,
  };
}

const invalidTicket = (message) => new ApiError(404, 'INVALID_TICKET', message);

async function checkIn(registrationId, user) {
  // one statement, so two volunteers cannot check in the same ticket
  const [result] = await pool.execute(
    "UPDATE registrations SET checked_in_at = NOW(), checked_in_by = ? WHERE id = ? AND status = 'registered' AND checked_in_at IS NULL",
    [user.id, registrationId],
  );
  const ticket = await describeTicket(registrationId, user);
  if (result.affectedRows) return ticket;
  if (ticket.status === 'cancelled') throw invalidTicket('This registration was cancelled.');
  throw new ApiError(409, 'ALREADY_CHECKED_IN', 'This ticket has been used.', { ticket });
}

export async function checkInByToken(event, token, user) {
  const [[registration]] = UUID.test(token)
    ? await pool.execute('SELECT r.id, r.event_id, e.title FROM registrations r JOIN events e ON e.id = r.event_id WHERE r.qr_token = ?', [token])
    : [[]];
  if (!registration) throw invalidTicket('This is not a valid ticket.');
  if (registration.event_id !== event.id) {
    throw new ApiError(409, 'WRONG_EVENT', 'This ticket is for a different event.', { event: registration.title });
  }
  return checkIn(registration.id, user);
}

export async function checkInById(registrationId, user) {
  const [[registration]] = await pool.execute('SELECT id, event_id FROM registrations WHERE id = ?', [registrationId]);
  if (!registration) throw new ApiError(404, 'NOT_FOUND', 'This registration does not exist.');
  await assertAssigned(registration.event_id, user);
  return checkIn(registrationId, user);
}

const hidePhone = (phone) => `${phone.slice(0, 3)}•• •••${phone.slice(-3)}`;
export const SEARCH_LIMIT = 50;

export async function searchAttendees(eventId, text) {
  if (text.length < 2) return [];
  const search = searchPeople(text);
  const [rows] = await pool.query(
    `SELECT r.id, u.name, u.email, u.phone, r.checked_in_at, e.start_date,
       (SELECT COUNT(*) FROM registration_sessions rs WHERE rs.registration_id = r.id) AS session_count
     FROM registrations r JOIN users u ON u.id = r.user_id JOIN events e ON e.id = r.event_id
     WHERE r.event_id = ? AND r.status = 'registered' AND ${search.sql} ORDER BY u.name, r.id LIMIT ?`,
    [eventId, ...search.values, SEARCH_LIMIT],
  );
  return rows.map(({ start_date, phone, ...row }) => ({ ...row, phone: hidePhone(phone), code: ticketCode(row.id, start_date) }));
}
