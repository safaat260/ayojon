import { pool, withTransaction } from '../../db/pool.js';
import { ApiError } from '../../utils/ApiError.js';
import { assertOwner, lockOwnEvent } from '../events/events.access.js';
import { TAKEN } from '../events/events.service.js';
import { notifySessionChanged, notifySessionDeleted } from '../notifications/notifications.service.js';

async function findSession(connection, sessionId, lock = '') {
  const [[row]] = await connection.execute(
    `SELECT s.*, ro.name AS room_name, ${TAKEN} AS taken FROM sessions s JOIN rooms ro ON ro.id = s.room_id WHERE s.id = ? ${lock}`,
    [sessionId],
  );
  return row;
}

/** Checks the room, the time and room clashes. The event must already be locked. */
async function checkSession(connection, event, data, sessionId = 0) {
  const [[room]] = await connection.execute('SELECT id, name FROM rooms WHERE id = ? AND event_id = ?', [data.room_id, event.id]);
  if (!room) throw new ApiError(400, 'VALIDATION_ERROR', 'Please check the highlighted fields.', { room_id: 'Choose a room of this event.' });

  if (data.end_time <= data.start_time) throw new ApiError(400, 'INVALID_TIME', 'The session must end after it starts.');
  if (data.start_time.slice(0, 10) < event.start_date || data.end_time.slice(0, 10) > event.end_date) {
    throw new ApiError(400, 'INVALID_TIME', `Choose a time between ${event.start_date} and ${event.end_date}.`);
  }
  const [[clash]] = await connection.execute(
    'SELECT title, start_time, end_time FROM sessions WHERE room_id = ? AND id <> ? AND start_time < ? AND ? < end_time LIMIT 1',
    [room.id, sessionId, data.end_time, data.start_time],
  );
  if (clash) {
    const time = `${clash.start_time.slice(11, 16)} to ${clash.end_time.slice(11, 16)}`;
    throw new ApiError(409, 'ROOM_CLASH', `"${clash.title}" uses ${room.name} from ${time}. Pick another room or time.`);
  }
}

export async function addSession(eventId, data, user) {
  const id = await withTransaction(async (connection) => {
    const event = await lockOwnEvent(connection, eventId, user);
    await checkSession(connection, event, data);
    const [result] = await connection.execute(
      'INSERT INTO sessions (event_id, room_id, title, speaker, description, start_time, end_time, seat_limit) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [eventId, data.room_id, data.title, data.speaker, data.description, data.start_time, data.end_time, data.seat_limit],
    );
    return result.insertId;
  });
  return findSession(pool, id);
}

async function eventOfSession(sessionId, user) {
  const [[row]] = await pool.execute('SELECT e.id, e.organizer_id FROM sessions s JOIN events e ON e.id = s.event_id WHERE s.id = ?', [sessionId]);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'This session does not exist.');
  assertOwner(row, user);
  return row.id;
}

/** Attendees who picked the session and now have another session at the same time. */
async function countClashingAttendees(sessionId) {
  const [[{ total }]] = await pool.execute(
    `SELECT COUNT(DISTINCT r.id) AS total
     FROM sessions s
     JOIN registration_sessions mine ON mine.session_id = s.id
     JOIN registrations r ON r.id = mine.registration_id AND r.status = 'registered'
     JOIN registration_sessions other ON other.registration_id = r.id AND other.session_id <> s.id
     JOIN sessions o ON o.id = other.session_id AND o.start_time < s.end_time AND s.start_time < o.end_time
     WHERE s.id = ?`,
    [sessionId],
  );
  return total;
}

export async function updateSession(sessionId, data, user) {
  const eventId = await eventOfSession(sessionId, user);
  const { event, before } = await withTransaction(async (connection) => {
    const lockedEvent = await lockOwnEvent(connection, eventId, user);
    await connection.execute('SELECT id FROM sessions WHERE id = ? FOR UPDATE', [sessionId]);
    const old = await findSession(connection, sessionId);
    if (!old) throw new ApiError(404, 'NOT_FOUND', 'This session does not exist.');
    await checkSession(connection, lockedEvent, data, sessionId);
    if (data.seat_limit < old.taken) {
      throw new ApiError(409, 'SEAT_LIMIT_TOO_LOW', `${old.taken} people are already registered, so the limit cannot be lower than that.`);
    }
    await connection.execute(
      'UPDATE sessions SET room_id = ?, title = ?, speaker = ?, description = ?, start_time = ?, end_time = ?, seat_limit = ? WHERE id = ?',
      [data.room_id, data.title, data.speaker, data.description, data.start_time, data.end_time, data.seat_limit, sessionId],
    );
    return { event: lockedEvent, before: old };
  });

  const session = await findSession(pool, sessionId);
  const changed = ['title', 'room_id', 'start_time', 'end_time'].some((key) => session[key] !== before[key]);
  const notified = changed ? await notifySessionChanged(event, before, session) : 0;
  const clashing = changed ? await countClashingAttendees(sessionId) : 0;
  return { session, notified, clashing };
}

export async function deleteSession(sessionId, user) {
  const eventId = await eventOfSession(sessionId, user);
  const { event, session, recipients } = await withTransaction(async (connection) => {
    const lockedEvent = await lockOwnEvent(connection, eventId, user);
    await connection.execute('SELECT id FROM sessions WHERE id = ? FOR UPDATE', [sessionId]);
    const old = await findSession(connection, sessionId);
    if (!old) throw new ApiError(404, 'NOT_FOUND', 'This session does not exist.');
    if (lockedEvent.status === 'published') {
      const [[{ total }]] = await connection.execute('SELECT COUNT(*) AS total FROM sessions WHERE event_id = ?', [eventId]);
      if (total <= 1) throw new ApiError(409, 'NOT_READY', 'A published event needs at least one session.');
    }
    // read the attendees before their selection is deleted
    const [people] = await connection.execute(
      `SELECT u.name, u.email FROM registration_sessions rs
       JOIN registrations r ON r.id = rs.registration_id AND r.status = 'registered'
       JOIN users u ON u.id = r.user_id WHERE rs.session_id = ?`,
      [sessionId],
    );
    await connection.execute('DELETE FROM sessions WHERE id = ?', [sessionId]);
    return { event: lockedEvent, session: old, recipients: people };
  });
  return { notified: notifySessionDeleted(event, session, recipients) };
}
