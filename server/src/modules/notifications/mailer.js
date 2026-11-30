import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';

const { host, port, user, pass, from } = env.mail;

const transport =
  host && from
    ? nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        ...(user && { auth: { user, pass } }),
        pool: true,
        maxConnections: 3,
      })
    : null;

/**
 * Sends one email per message in the background and returns how many were queued.
 * A failed email is only logged, because the database change is already saved.
 */
export function sendEmails(messages) {
  if (!transport) {
    if (messages.length) console.warn(`Email is not set up (SMTP_HOST, MAIL_FROM), ${messages.length} message(s) skipped.`);
    return 0;
  }
  for (const message of messages) {
    transport.sendMail({ from, ...message }).catch((error) => console.error(`Email failed: ${error.message}`));
  }
  return messages.length;
}

export const closeMailer = () => transport?.close();
