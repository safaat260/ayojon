import { pool } from '../../db/pool.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { ApiError } from '../../utils/ApiError.js';
import { idParam } from '../../utils/fields.js';

export function assertOwner(event, user) {
  if (!event) throw new ApiError(404, 'NOT_FOUND', 'This event does not exist.');
  if (event.organizer_id !== user.id) throw new ApiError(403, 'FORBIDDEN', 'This is not your event.');
}

/** Locks the event for the rest of the transaction, so two edits cannot overlap. */
export async function lockOwnEvent(connection, eventId, user) {
  const [[event]] = await connection.execute('SELECT * FROM events WHERE id = ? FOR UPDATE', [eventId]);
  assertOwner(event, user);
  return event;
}

async function loadOwnEvent(req, res, next) {
  const [[event]] = await pool.execute('SELECT * FROM events WHERE id = ?', [idParam(req)]);
  assertOwner(event, req.user);
  req.event = event;
  next();
}

export const organizerOnly = [requireAuth, requireRole('organizer')];

/** For routes like /events/:id/...: only the organizer of the event. Puts it on req.event. */
export const ownEvent = [...organizerOnly, loadOwnEvent];
