import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.SMTP_HOST = 'smtp.invalid';
process.env.SMTP_USER = '';
process.env.MAIL_FROM = 'Ayojon <no-reply@example.com>';
const { sendEmails, closeMailer } = await import('../src/modules/notifications/mailer.js');

test('a real mail server never gets emails for the demo accounts', () => {
  const to = (address) => ({ to: { name: 'Test', address }, subject: 'x', text: 'x' });
  assert.equal(sendEmails([to('attendee@example.com'), to('A@EXAMPLE.ORG'), to('b@example.net')]), 0);
  assert.equal(sendEmails([]), 0);
  closeMailer();
});
