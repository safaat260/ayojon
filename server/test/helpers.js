/*
 * Starts the API against its own test database (ayojon_test_<name>), never the normal one,
 * and catches emails with a small local mail server.
 */
import { readFile } from 'node:fs/promises';
import net from 'node:net';
import mysql from 'mysql2/promise';

function startMailServer() {
  const emails = [];
  const server = net.createServer((socket) => {
    let data = null;
    let buffer = '';
    let to = [];
    socket.on('error', () => {});
    socket.write('220 test\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      let end;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data !== null) {
          if (line === '.') {
            emails.push({ to, raw: data });
            data = null;
            to = [];
            socket.write('250 ok\r\n');
          } else data += `${line}\n`;
        } else if (/^RCPT TO/i.test(line)) {
          to.push(line.match(/<(.*)>/)[1]);
          socket.write('250 ok\r\n');
        } else if (/^DATA/i.test(line)) {
          data = '';
          socket.write('354 go\r\n');
        } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, emails, port: server.address().port })));
}

export async function startApi(name) {
  const mail = await startMailServer();
  const database = `ayojon_test_${name}`;
  process.env.DB_NAME = database;
  process.env.JWT_SECRET ||= 'test-secret-test-secret';
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(mail.port);
  process.env.SMTP_USER = '';
  process.env.MAIL_FROM = 'Ayojon <no-reply@example.com>';

  const { connectionOptions } = await import('../src/db/options.js');
  const db = await mysql.createConnection({ ...connectionOptions(), multipleStatements: true, dateStrings: true });
  await db.query("SET time_zone = '+06:00'");
  await db.query(`DROP DATABASE IF EXISTS ${database}; CREATE DATABASE ${database} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE ${database}`);
  await db.query(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  const { seed, DEMO_PASSWORD } = await import('../db/seed.js');
  await seed(db, '2030-06-01'); // a fixed Saturday, so results never depend on today

  const { app } = await import('../src/app.js');
  const { pool } = await import('../src/db/pool.js');
  const { registerUser } = await import('../src/modules/auth/auth.service.js');
  const { closeMailer } = await import('../src/modules/notifications/mailer.js');
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function call(method, path, { token, body } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    const text = await response.text();
    const isJson = response.headers.get('content-type')?.includes('json');
    const data = isJson && text ? JSON.parse(text) : null;
    return { status: response.status, data, text, code: data?.error?.code, headers: response.headers };
  }

  const login = async (email) => (await call('POST', '/auth/login', { body: { email, password: DEMO_PASSWORD } })).data.token;

  /** Without the API, because tests create more accounts than the rate limit allows. */
  const signUp = (email, role, phone) => registerUser({ name: 'Test Person', email, phone, password: DEMO_PASSWORD, role });

  /** Waits until this many emails have arrived, then returns and clears them. */
  async function takeEmails(count) {
    for (let i = 0; i < 100 && mail.emails.length < count; i++) await new Promise((r) => setTimeout(r, 30));
    await new Promise((r) => setTimeout(r, 60));
    return mail.emails.splice(0);
  }

  async function stop() {
    closeMailer();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
    await db.query(`DROP DATABASE ${database}`);
    await db.end();
    mail.server.close();
  }

  return { base, call, login, signUp, db, takeEmails, stop };
}
