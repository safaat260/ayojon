import { pool } from '../../db/pool.js';
import { ApiError } from '../../utils/ApiError.js';

export async function listVolunteers(eventId) {
  const [rows] = await pool.execute(
    `SELECT u.id, u.name, u.email, v.created_at AS added_at,
       COUNT(r.id) AS check_ins, MAX(r.checked_in_at) AS last_check_in, MAX(r.checked_in_at) >= NOW() - INTERVAL 15 MINUTE AS active
     FROM event_volunteers v
     JOIN users u ON u.id = v.user_id
     LEFT JOIN registrations r ON r.event_id = v.event_id AND r.checked_in_by = u.id
     WHERE v.event_id = ? GROUP BY u.id, v.created_at ORDER BY u.name, u.id`,
    [eventId],
  );
  return rows.map((row) => ({ ...row, active: Boolean(row.active) }));
}

export async function addVolunteer(eventId, email) {
  const [[user]] = await pool.execute("SELECT id, name FROM users WHERE email = ? AND role = 'volunteer'", [email]);
  if (!user) {
    throw new ApiError(404, 'VOLUNTEER_NOT_FOUND', 'No volunteer account uses this email. Ask them to sign up as a Volunteer first.');
  }
  try {
    await pool.execute('INSERT INTO event_volunteers (event_id, user_id) VALUES (?, ?)', [eventId, user.id]);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw new ApiError(409, 'ALREADY_ASSIGNED', `${user.name} is already a volunteer of this event.`);
    throw error;
  }
}

/** Access stops right away. The check-ins they made stay saved. */
export async function removeVolunteer(eventId, userId) {
  const [result] = await pool.execute('DELETE FROM event_volunteers WHERE event_id = ? AND user_id = ?', [eventId, userId]);
  if (!result.affectedRows) throw new ApiError(404, 'NOT_FOUND', 'This person is not a volunteer of this event.');
}

/** Events of the logged-in volunteer. today_start and today_end are empty when no session runs today. */
export async function listAssignedEvents(user) {
  const count = (condition) => `(SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND ${condition})`;
  const [rows] = await pool.execute(
    `SELECT e.id, e.title, e.venue, e.start_date, e.end_date, e.status,
       ${count("r.status = 'registered'")} AS registered,
       ${count("r.status = 'registered' AND r.checked_in_at IS NOT NULL")} AS checked_in,
       ${count('r.checked_in_by = v.user_id')} AS my_check_ins,
       (SELECT MAX(r.checked_in_at) FROM registrations r WHERE r.event_id = e.id AND r.checked_in_by = v.user_id) AS my_last_check_in,
       (SELECT MIN(s.start_time) FROM sessions s WHERE s.event_id = e.id AND DATE(s.start_time) = CURDATE()) AS today_start,
       (SELECT MAX(s.end_time) FROM sessions s WHERE s.event_id = e.id AND DATE(s.start_time) = CURDATE()) AS today_end,
       (SELECT MIN(s.start_time) FROM sessions s WHERE s.event_id = e.id) AS first_start
     FROM event_volunteers v JOIN events e ON e.id = v.event_id
     WHERE v.user_id = ? AND e.status <> 'draft' ORDER BY e.start_date, e.id`,
    [user.id],
  );
  return rows;
}
