import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import { startApi } from './helpers.js';

let api, organizer, attendee;
const SECRET = () => process.env.JWT_SECRET;
const CONFERENCE = 1;

before(async () => {
  api = await startApi('security');
  organizer = await api.login('organizer@example.com');
  attendee = await api.login('attendee@example.com');
});
after(() => api.stop());

const raw = (path, options) => fetch(`${api.base}${path}`, options);
const me = (token) => api.call('GET', '/auth/me', { token });
const signUp = (changes) =>
  api.call('POST', '/auth/register', {
    body: { name: 'New Person', email: 'new@example.com', phone: '01911111111', password: 'Demo12345', role: 'attendee', ...changes },
  });

test('safe response headers, and no server name', async () => {
  const response = await raw('/events');
  assert.equal(response.headers.get('x-powered-by'), null);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(response.headers.get('content-security-policy'));
  assert.ok(response.headers.get('strict-transport-security'));
});

test('other websites cannot read the API', async () => {
  const evil = await raw('/events', { headers: { Origin: 'https://evil.example' } });
  assert.notEqual(evil.headers.get('access-control-allow-origin'), 'https://evil.example');
  assert.notEqual(evil.headers.get('access-control-allow-origin'), '*');
});

test('forged, changed and expired tokens are refused', async () => {
  const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from('{"sub":"1","role":"organizer"}').toString('base64url')}.`;
  const tokens = {
    'alg none': none,
    'wrong secret': jwt.sign({ role: 'organizer' }, 'another-secret-another', { subject: '1' }),
    expired: jwt.sign({ role: 'organizer' }, SECRET(), { subject: '1', expiresIn: -1 }),
    'other algorithm': jwt.sign({ role: 'organizer' }, SECRET(), { subject: '1', algorithm: 'HS512' }),
    'unknown user': jwt.sign({ role: 'organizer' }, SECRET(), { subject: '99999' }),
    'sql in subject': jwt.sign({ role: 'organizer' }, SECRET(), { subject: '0 OR 1=1' }),
    cut: attendee.slice(0, -3),
  };
  for (const [name, token] of Object.entries(tokens)) assert.equal((await me(token)).code, 'UNAUTHORIZED', name);
});

test('the role comes from the database, not from the token', async () => {
  const id = (await me(attendee)).data.user.id;
  const token = jwt.sign({ role: 'organizer' }, SECRET(), { subject: String(id) });
  assert.equal((await api.call('GET', '/organizer/events', { token })).code, 'FORBIDDEN');
});

test('wrong requests get a 4xx answer and no details of the server', async () => {
  const json = { 'Content-Type': 'application/json' };
  const cases = {
    'broken json': ['/auth/login', { method: 'POST', headers: json, body: '{"email":' }, 400],
    'too large': ['/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email: 'x'.repeat(200000) }) }, 413],
    'bad address': ['/events/%E0%A4%A', {}, 400],
    'unknown charset': ['/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=nonsense' }, body: '{}' }, 415],
    'no body': ['/auth/login', { method: 'POST' }, 400],
    'array body': ['/auth/login', { method: 'POST', headers: json, body: '[]' }, 400],
    'null body': ['/auth/login', { method: 'POST', headers: json, body: 'null' }, 400],
    'unknown path': ['/nothing', {}, 404],
    'strange id': ['/events/1;DROP TABLE users', {}, 404],
    'huge id': ['/events/99999999999999999999', {}, 404],
  };
  for (const [name, [path, options, status]] of Object.entries(cases)) {
    const response = await raw(path, options);
    const text = await response.text();
    assert.equal(response.status, status, `${name}: ${text}`);
    assert.ok(JSON.parse(text).error.code, name);
    assert.doesNotMatch(text, /node_modules|at .*\.js|SELECT|mysql|stack/i, name);
  }
});

test('objects and arrays instead of text are refused', async () => {
  for (const email of [{ $gt: '' }, ['a@example.com'], 5, true, null]) {
    assert.equal((await api.call('POST', '/auth/login', { body: { email, password: 'x' } })).code, 'VALIDATION_ERROR');
  }
  assert.equal((await api.call('POST', '/auth/login', { body: { email: "' OR 1=1 -- ", password: 'x' } })).code, 'VALIDATION_ERROR');
  assert.equal((await raw('/events?q[]=a&q[]=b')).status, 200);
  assert.equal((await raw(`/events?q=${'a'.repeat(5000)}`)).status, 200);
});

test('extra fields cannot change protected values', async () => {
  const created = await signUp({ id: 1, created_at: '2000-01-01', password_hash: 'x', email: 'extra@example.com' });
  assert.equal(created.status, 201, created.text);
  assert.notEqual(created.data.user.id, 1);
  const before = (await api.call('GET', `/events/${CONFERENCE}`)).data.event;
  const body = { title: 'New title', description: '', venue: before.venue, start_date: before.start_date, end_date: before.end_date, contact_email: before.contact_email, organizer_id: 999, status: 'closed' };
  const changed = await api.call('PUT', `/events/${CONFERENCE}`, { token: organizer, body });
  assert.deepEqual([changed.status, changed.data.event.status, changed.data.event.is_owner], [200, 'published', true]);
});

test('passwords and secrets are never in an answer', async () => {
  for (const [path, token] of [['/auth/me', attendee], ['/me/registrations', attendee], [`/events/${CONFERENCE}`, null], [`/events/${CONFERENCE}/attendees`, organizer], [`/events/${CONFERENCE}/volunteers`, organizer]]) {
    const { text } = await api.call('GET', path, { token });
    assert.doesNotMatch(text, /password|\$2[aby]\$/i, path);
    if (path !== '/me/registrations') assert.doesNotMatch(text, /qr_token/, path);
  }
});

test('html in names is stored as text and escaped in emails', async () => {
  const name = '<img src=x onerror=alert(1)>';
  const { token } = (await signUp({ name, email: 'html@example.com', phone: '01922222222' })).data;
  await api.takeEmails(0);
  const result = await api.call('POST', `/events/${CONFERENCE}/register`, { token, body: { sessionIds: [1] } });
  assert.equal(result.data.registration.attendee.name, name);
  const [{ raw: email }] = await api.takeEmails(1);
  const html = email.split(/Content-Type: text\/html/i)[1];
  assert.doesNotMatch(html.replaceAll('=\n', ''), /<img src/);
});

test('a new line in a title cannot add an email header', async () => {
  await api.db.query("UPDATE events SET title = 'Hi\r\nBcc: victim@example.com' WHERE id = ?", [CONFERENCE]);
  const { token } = (await signUp({ email: 'header@example.com', phone: '01933333333' })).data;
  await api.takeEmails(0);
  await api.call('POST', `/events/${CONFERENCE}/register`, { token, body: { sessionIds: [1] } });
  const [email] = await api.takeEmails(1);
  assert.deepEqual(email.to, ['header@example.com']);
  assert.doesNotMatch(email.raw.split('\n\n')[0], /^Bcc:/im);
});

test('the right field is named when an email is already used', async () => {
  assert.equal((await signUp({ email: 'phone@example.com', phone: '01944444444' })).status, 201);
  assert.equal((await signUp({ email: 'phone@example.com', phone: '01955555555' })).code, 'EMAIL_TAKEN');
  assert.equal((await signUp({ email: 'email@example.com', phone: '01944444444' })).code, 'PHONE_TAKEN');
});
