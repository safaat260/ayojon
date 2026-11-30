import { pool } from '../../db/pool.js';
import { sendEmails } from './mailer.js';
import { buildEmail, formatWhen } from './templates.js';

const toMessages = (people, make) => people.map((person) => ({ to: { name: person.name, address: person.email }, ...make(person) }));

/** Emails everyone who picked the session. Returns the number of emails. */
export async function notifySessionChanged(event, before, after) {
  const [people] = await pool.execute(
    `SELECT u.name, u.email FROM registration_sessions rs
     JOIN registrations r ON r.id = rs.registration_id AND r.status = 'registered'
     JOIN users u ON u.id = r.user_id WHERE rs.session_id = ?`,
    [after.id],
  );
  const rows = [
    ['Session', before.title, after.title],
    ['Time', formatWhen(before.start_time, before.end_time), formatWhen(after.start_time, after.end_time)],
    ['Room', before.room_name, after.room_name],
  ].map(([label, old, now]) => [label, old === now ? now : `${now} (was ${old})`]);

  return sendEmails(
    toMessages(people, ({ name }) =>
      buildEmail({
        subject: `Session changed: ${after.title}`,
        name,
        event,
        lines: [`A session you picked at ${event.title} has changed.`, ...rows, 'Please check that it does not overlap with your other sessions.'],
      }),
    ),
  );
}

export function notifySessionDeleted(event, session, people) {
  return sendEmails(
    toMessages(people, ({ name }) =>
      buildEmail({
        subject: `Session cancelled: ${session.title}`,
        name,
        event,
        lines: [
          `A session you picked at ${event.title} has been cancelled.`,
          ['Session', session.title],
          ['Time', formatWhen(session.start_time, session.end_time)],
          'Your registration and your other sessions have not changed.',
        ],
      }),
    ),
  );
}
