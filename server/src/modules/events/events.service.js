import { pool, withTransaction } from '../../db/pool.js';
import { ApiError } from '../../utils/ApiError.js';
import { assertOwner, lockOwnEvent } from './events.access.js';

/** Can people register now? Uses the alias e. */
export const REGISTRATION_OPEN = `(e.status = 'published' AND e.end_date >= CURDATE()
  AND (e.registration_deadline IS NULL OR e.registration_deadline >= NOW()))`;

const PUBLIC_FIELDS = `e.id, e.title, e.description, e.venue, e.start_date, e.end_date, e.registration_deadline,
  e.contact_email, e.status, ${REGISTRATION_OPEN} AS registration_open`;

/** Seats taken in a session. Cancelled registrations do not count. */
export const TAKEN = `(SELECT COUNT(*) FROM registration_sessions rs JOIN registrations r ON r.id = rs.registration_id
  WHERE rs.session_id = s.id AND r.status = 'registered')`;

const withFlags = (row) => ({ ...row, registration_open: Boolean(row.registration_open) });

export async function listPublicEvents(search) {
  const text = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
  const [rows] = await pool.execute(
    `SELECT ${PUBLIC_FIELDS}, (SELECT COUNT(*) FROM sessions s WHERE s.event_id = e.id) AS session_count
     FROM events e
     WHERE e.status = 'published' AND e.end_date >= CURDATE() AND (e.title LIKE ? OR e.venue LIKE ? OR e.description LIKE ?)
     ORDER BY e.start_date, e.id`,
    [text, text, text],
  );
  return rows.map(withFlags);
}

/** Event with rooms and sessions. Drafts, and the notes for the chatbot, are only for the organizer. */
export async function getEvent(eventId, user) {
  const [[row]] = await pool.execute(
    `SELECT ${PUBLIC_FIELDS}, e.organizer_id, e.extra_info,
       (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status = 'registered') AS registration_count,
       (SELECT COUNT(*) FROM event_volunteers v WHERE v.event_id = e.id) AS volunteer_count
     FROM events e WHERE e.id = ?`,
    [eventId],
  );
  const isOwner = Boolean(row && user && row.organizer_id === user.id);
  if (!row || (row.status === 'draft' && !isOwner)) throw new ApiError(404, 'NOT_FOUND', 'This event does not exist.');

  const [rooms] = await pool.execute('SELECT id, name, capacity FROM rooms WHERE event_id = ? ORDER BY id', [eventId]);
  const [sessions] = await pool.execute(
    `SELECT s.id, s.room_id, ro.name AS room_name, s.title, s.speaker, s.description, s.start_time, s.end_time, s.seat_limit, ${TAKEN} AS taken
     FROM sessions s JOIN rooms ro ON ro.id = s.room_id
     WHERE s.event_id = ? ORDER BY s.start_time, s.id`,
    [eventId],
  );
  const { organizer_id, extra_info, volunteer_count, ...event } = withFlags(row);
  return {
    ...event,
    ...(isOwner && { extra_info, volunteer_count }),
    is_owner: isOwner,
    rooms,
    sessions: sessions.map((s) => ({ ...s, seats_left: Math.max(0, s.seat_limit - s.taken) })),
  };
}

export async function listOwnEvents(user) {
  const [rows] = await pool.execute(
    `SELECT e.id, e.title, e.venue, e.start_date, e.end_date, e.status,
       (SELECT COUNT(*) FROM sessions s WHERE s.event_id = e.id) AS session_count,
       (SELECT COUNT(*) FROM rooms ro WHERE ro.event_id = e.id) AS room_count,
       (SELECT COUNT(*) FROM event_volunteers v WHERE v.event_id = e.id) AS volunteer_count,
       (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status = 'registered') AS registration_count,
       (SELECT COUNT(r.checked_in_at) FROM registrations r WHERE r.event_id = e.id AND r.status = 'registered') AS checked_in_count
     FROM events e WHERE e.organizer_id = ? ORDER BY e.start_date DESC, e.id DESC`,
    [user.id],
  );
  return rows;
}

export async function getEventStats(event) {
  const [sessions] = await pool.execute(
    `SELECT s.id, s.title, s.start_time, s.end_time, s.seat_limit, ${TAKEN} AS taken,
       (SELECT COUNT(*) FROM registration_sessions rs JOIN registrations r ON r.id = rs.registration_id
        WHERE rs.session_id = s.id AND r.status = 'registered' AND r.checked_in_at IS NOT NULL) AS checked_in
     FROM sessions s WHERE s.event_id = ? ORDER BY s.start_time, s.id`,
    [event.id],
  );
  const [activity] = await pool.execute(
    `(SELECT 'registered' AS type, u.name, NULL AS volunteer, r.created_at AS at, r.id
        FROM registrations r JOIN users u ON u.id = r.user_id WHERE r.event_id = ? AND r.status = 'registered')
     UNION ALL
     (SELECT 'checked_in', u.name, v.name, r.checked_in_at, r.id
        FROM registrations r JOIN users u ON u.id = r.user_id LEFT JOIN users v ON v.id = r.checked_in_by
        WHERE r.event_id = ? AND r.checked_in_at IS NOT NULL)
     ORDER BY at DESC, id DESC LIMIT 6`,
    [event.id, event.id],
  );
  return { sessions, activity };
}

export async function createEvent(data, user) {
  const { rooms, ...e } = data;
  return withTransaction(async (connection) => {
    const [result] = await connection.execute(
      `INSERT INTO events (organizer_id, title, description, venue, start_date, end_date, registration_deadline, contact_email, extra_info)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [user.id, e.title, e.description, e.venue, e.start_date, e.end_date, e.registration_deadline ?? null, e.contact_email, e.extra_info],
    );
    for (const room of rooms) {
      await connection.execute('INSERT INTO rooms (event_id, name, capacity) VALUES (?, ?, ?)', [result.insertId, room.name, room.capacity]);
    }
    return result.insertId;
  });
}

export async function updateEvent(eventId, e, user) {
  await withTransaction(async (connection) => {
    await lockOwnEvent(connection, eventId, user);
    const [outside] = await connection.execute(
      'SELECT title FROM sessions WHERE event_id = ? AND (DATE(start_time) < ? OR DATE(end_time) > ?) LIMIT 1',
      [eventId, e.start_date, e.end_date],
    );
    if (outside.length) {
      throw new ApiError(400, 'INVALID_TIME', `"${outside[0].title}" would be outside the new dates. Move or delete that session first.`);
    }
    await connection.execute(
      `UPDATE events SET title = ?, description = ?, venue = ?, start_date = ?, end_date = ?,
         registration_deadline = ?, contact_email = ?, extra_info = ? WHERE id = ?`,
      [e.title, e.description, e.venue, e.start_date, e.end_date, e.registration_deadline ?? null, e.contact_email, e.extra_info, eventId],
    );
  });
}

export async function changeStatus(eventId, status, user) {
  await withTransaction(async (connection) => {
    const event = await lockOwnEvent(connection, eventId, user);
    if (status === event.status) return;
    if (status === 'published') {
      const [[ready]] = await connection.execute(
        'SELECT (SELECT COUNT(*) FROM rooms WHERE event_id = ?) AS rooms, (SELECT COUNT(*) FROM sessions WHERE event_id = ?) AS sessions',
        [eventId, eventId],
      );
      if (!ready.rooms || !ready.sessions) {
        throw new ApiError(409, 'NOT_READY', 'Add at least one room and one session before publishing.');
      }
    }
    if (status === 'draft' && (await hasRegistrations(connection, eventId))) {
      throw new ApiError(409, 'HAS_REGISTRATIONS', 'People have registered, so this event cannot go back to draft. Close it instead.');
    }
    await connection.execute('UPDATE events SET status = ? WHERE id = ?', [status, eventId]);
  });
}

export async function deleteEvent(eventId, user) {
  await withTransaction(async (connection) => {
    await lockOwnEvent(connection, eventId, user);
    if (await hasRegistrations(connection, eventId)) {
      throw new ApiError(409, 'HAS_REGISTRATIONS', 'You cannot delete an event that has registrations. Close it instead.');
    }
    // sessions first: they protect the rooms that are deleted together with the event
    await connection.execute('DELETE FROM sessions WHERE event_id = ?', [eventId]);
    await connection.execute('DELETE FROM events WHERE id = ?', [eventId]);
  });
}

async function hasRegistrations(connection, eventId) {
  const [rows] = await connection.execute('SELECT 1 FROM registrations WHERE event_id = ? LIMIT 1', [eventId]);
  return rows.length > 0;
}

export async function addRoom(eventId, room, user) {
  return withTransaction(async (connection) => {
    await lockOwnEvent(connection, eventId, user);
    const [result] = await connection.execute('INSERT INTO rooms (event_id, name, capacity) VALUES (?, ?, ?)', [eventId, room.name, room.capacity]);
    return { id: result.insertId, ...room };
  });
}

async function assertOwnRoom(roomId, user) {
  const [[row]] = await pool.execute('SELECT e.id, e.organizer_id FROM rooms ro JOIN events e ON e.id = ro.event_id WHERE ro.id = ?', [roomId]);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'This room does not exist.');
  assertOwner(row, user);
  return row.id;
}

export async function updateRoom(roomId, room, user) {
  await assertOwnRoom(roomId, user);
  await pool.execute('UPDATE rooms SET name = ?, capacity = ? WHERE id = ?', [room.name, room.capacity, roomId]);
  return { id: roomId, ...room };
}

export async function deleteRoom(roomId, user) {
  const eventId = await assertOwnRoom(roomId, user);
  await withTransaction(async (connection) => {
    const event = await lockOwnEvent(connection, eventId, user);
    const [used] = await connection.execute('SELECT 1 FROM sessions WHERE room_id = ? LIMIT 1', [roomId]);
    if (used.length) throw new ApiError(409, 'ROOM_IN_USE', 'This room has sessions. Move or delete them first.');
    if (event.status === 'published') {
      const [[{ total }]] = await connection.execute('SELECT COUNT(*) AS total FROM rooms WHERE event_id = ?', [eventId]);
      if (total <= 1) throw new ApiError(409, 'NOT_READY', 'A published event needs at least one room.');
    }
    await connection.execute('DELETE FROM rooms WHERE id = ?', [roomId]);
  });
}
