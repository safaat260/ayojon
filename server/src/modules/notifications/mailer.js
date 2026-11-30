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

// The demo accounts do not exist. A real mail server would send every one of these emails back.
const isLocal = ['127.0.0.1', 'localhost'].includes(host);
const canReceive = (message) => isLocal || !/@example\.(com|net|org)$/i.test(message.to.address);

/**
 * Sends one email per message in the background and returns how many were queued.
 * A failed email is only logged, because the database change is already saved.
 * Demo addresses (example.com) are skipped.
 */
export function sendEmails(messages) {
  if (!transport) {
    if (messages.length) console.warn(`Email is not set up (SMTP_HOST, MAIL_FROM), ${messages.length} message(s) skipped.`);
    return 0;
  }
  const real = messages.filter(canReceive);
  for (const message of real) {
    transport.sendMail({ from, ...message }).catch((error) => console.error(`Email failed: ${error.message}`));
  }
  return real.length;
}

export const closeMailer = () => transport?.close();
