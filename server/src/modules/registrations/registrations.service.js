import { randomUUID } from 'node:crypto';
import { pool, withTransaction } from '../../db/pool.js';
import { ApiError } from '../../utils/ApiError.js';
import { REGISTRATION_OPEN, TAKEN } from '../events/events.service.js';
import { sendConfirmation } from './registrations.emails.js';

/**
 * Locks the event row for the rest of the transaction. Registrations and session edits of one event
 * take the same lock, so the seat counts read after it cannot change before the commit.
 */
async function lockOpenEvent(connection, eventId) {
  const [[event]] = await connection.execute(
    `SELECT e.*, ${REGISTRATION_OPEN} AS registration_open FROM events e WHERE e.id = ? FOR UPDATE`,
    [eventId],
  );
  if (!event || event.status === 'draft') throw new ApiError(404, 'NOT_FOUND', 'This event does not exist.');
  if (!event.registration_open) throw new ApiError(409, 'REGISTRATION_CLOSED', 'Registration for this event is closed.');
  return event;
}

const overlaps = (a, b) => a.start_time < b.end_time && b.start_time < a.end_time;

/** Checks the chosen sessions. Sessions in heldIds already have a seat for this attendee. */
async function checkSessions(connection, event, sessionIds, heldIds = []) {
  const [all] = await connection.execute(
    `SELECT s.id, s.title, s.start_time, s.end_time, s.seat_limit, ro.name AS room_name, s.start_time <= NOW() AS started, ${TAKEN} AS taken
     FROM sessions s JOIN rooms ro ON ro.id = s.room_id WHERE s.event_id = ? ORDER BY s.start_time, s.id`,
    [event.id],
  );
  const chosen = all.filter((s) => sessionIds.includes(s.id));
  if (chosen.length !== sessionIds.length) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'One of the sessions is not part of this event any more. Please choose again.');
  }

  for (const [i, a] of chosen.entries()) {
    const b = chosen.slice(i + 1).find((other) => overlaps(a, other));
    if (b) throw new ApiError(409, 'TIME_CLASH', `"${a.title}" and "${b.title}" run at the same time.`, { sessionIds: [a.id, b.id] });
  }

  const added = chosen.filter((s) => !heldIds.includes(s.id));
  const started = added.find((s) => s.started);
  if (started) throw new ApiError(409, 'SESSION_STARTED', `"${started.title}" has already started.`, { sessionIds: [started.id] });

  const full = added.filter((s) => s.taken >= s.seat_limit);
  if (full.length) {
    const names = full.map((s) => `"${s.title}"`).join(', ');
    throw new ApiError(409, 'SESSION_FULL', `${names} ${full.length > 1 ? 'are' : 'is'} full.`, { sessionIds: full.map((s) => s.id) });
  }
  return chosen;
}

async function savePicks(connection, registrationId, sessionIds) {
  await connection.execute('DELETE FROM registration_sessions WHERE registration_id = ?', [registrationId]);
  await connection.query('INSERT INTO registration_sessions (registration_id, session_id) VALUES ?', [
    sessionIds.map((id) => [registrationId, id]),
  ]);
}

export async function register(eventId, sessionIds, user) {
  const { id, event, sessions } = await withTransaction(async (connection) => {
    const lockedEvent = await lockOpenEvent(connection, eventId);
    const [[existing]] = await connection.execute('SELECT id, status FROM registrations WHERE event_id = ? AND user_id = ?', [eventId, user.id]);
    if (existing?.status === 'registered') {
      throw new ApiError(409, 'ALREADY_REGISTERED', 'You are already registered for this event.');
    }
    const chosen = await checkSessions(connection, lockedEvent, sessionIds);

    let registrationId = existing?.id;
    if (existing) {
      // registering again after a cancellation: same row, but the old QR code stays useless
      await connection.execute(
        `UPDATE registrations SET status = 'registered', qr_token = ?, checked_in_at = NULL, checked_in_by = NULL, created_at = NOW() WHERE id = ?`,
        [randomUUID(), registrationId],
      );
    } else {
      const [result] = await connection.execute('INSERT INTO registrations (event_id, user_id, qr_token) VALUES (?, ?, ?)', [
        eventId,
        user.id,
        randomUUID(),
      ]);
      registrationId = result.insertId;
    }
    await savePicks(connection, registrationId, sessionIds);
    return { id: registrationId, event: lockedEvent, sessions: chosen };
  });

  const emailed = sendConfirmation(event, user, sessions);
  return { registration: await getRegistration(id, user), emailed };
}

const FIELDS = `r.id, r.event_id, r.status, r.checked_in_at, r.created_at, e.title, e.venue, e.start_date, e.end_date,
  e.contact_email, e.registration_deadline, ${REGISTRATION_OPEN} AS registration_open, e.end_date < CURDATE() AS ended`;

const PICKED = `SELECT rs.registration_id, s.id, s.title, s.speaker, s.start_time, s.end_time, ro.name AS room_name
  FROM registration_sessions rs JOIN sessions s ON s.id = rs.session_id JOIN rooms ro ON ro.id = s.room_id`;

const withFlags = (row) => ({ ...row, registration_open: Boolean(row.registration_open), ended: Boolean(row.ended) });

export async function listRegistrations(user) {
  const [rows] = await pool.execute(
    `SELECT ${FIELDS} FROM registrations r JOIN events e ON e.id = r.event_id WHERE r.user_id = ?
     ORDER BY r.status = 'cancelled', ended, e.start_date, r.id`,
    [user.id],
  );
  const [picks] = await pool.execute(`SELECT rs.registration_id, rs.session_id FROM registration_sessions rs
     JOIN registrations r ON r.id = rs.registration_id WHERE r.user_id = ?`, [user.id]);
  return rows.map((row) => ({
    ...withFlags(row),
    session_ids: picks.filter((p) => p.registration_id === row.id).map((p) => p.session_id),
  }));
}

/** The ticket. Other people's registrations look like they do not exist. */
export async function getRegistration(registrationId, user) {
  const [[row]] = await pool.execute(
    `SELECT ${FIELDS}, r.qr_token FROM registrations r JOIN events e ON e.id = r.event_id WHERE r.id = ? AND r.user_id = ?`,
    [registrationId, user.id],
  );
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'This ticket does not exist.');
  const [sessions] = await pool.execute(`${PICKED} WHERE rs.registration_id = ? ORDER BY s.start_time, s.id`, [registrationId]);
  const { qr_token, ...registration } = withFlags(row);
  return {
    ...registration,
    qr_token: registration.status === 'registered' ? qr_token : null,
    attendee: { name: user.name, email: user.email },
    sessions: sessions.map(({ registration_id, ...session }) => session),
  };
}

export async function changeSessions(registrationId, sessionIds, user) {
  const { event_id: eventId } = await getRegistration(registrationId, user);
  await withTransaction(async (connection) => {
    const event = await lockOpenEvent(connection, eventId);
    const [[registration]] = await connection.execute('SELECT status FROM registrations WHERE id = ?', [registrationId]);
    if (registration.status !== 'registered') throw new ApiError(409, 'REGISTRATION_CANCELLED', 'This registration was cancelled.');
    const [held] = await connection.execute('SELECT session_id FROM registration_sessions WHERE registration_id = ?', [registrationId]);
    await checkSessions(connection, event, sessionIds, held.map((row) => row.session_id));
    await savePicks(connection, registrationId, sessionIds);
  });
  return getRegistration(registrationId, user);
}

export async function cancelRegistration(registrationId, user) {
  const registration = await getRegistration(registrationId, user);
  if (registration.status === 'cancelled') return;
  if (registration.ended) throw new ApiError(409, 'REGISTRATION_CLOSED', 'This event is over.');
  // one statement, so a volunteer cannot check the ticket in at the same moment
  const [result] = await pool.execute(
    `UPDATE registrations SET status = 'cancelled' WHERE id = ? AND status = 'registered' AND checked_in_at IS NULL`,
    [registrationId],
  );
  if (!result.affectedRows) {
    throw new ApiError(409, 'ALREADY_CHECKED_IN', 'You have already checked in, so this registration cannot be cancelled.');
  }
}
