import { sendEmails } from '../notifications/mailer.js';
import { buildEmail, formatWhen } from '../notifications/templates.js';

/** Returns true when the email was queued. */
export function sendConfirmation(event, user, sessions) {
  const email = buildEmail({
    subject: `Registration confirmed: ${event.title}`,
    name: user.name,
    event,
    lines: [
      `You are registered for ${event.title}.`,
      ['Venue', event.venue],
      'Your sessions:',
      ...sessions.map((s) => [formatWhen(s.start_time, s.end_time), `${s.title} (${s.room_name})`]),
      'Show the QR code of your ticket at the entrance.',
    ],
  });
  return sendEmails([{ to: { name: user.name, address: user.email }, ...email }]) > 0;
}
