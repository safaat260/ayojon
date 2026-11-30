import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { startApi } from './helpers.js';

const CONFERENCE = 1;
const DRAFT = 2;
let api, organizer, other, volunteer, volunteer2, outsider, attendee, outsiderUser;

before(async () => {
  api = await startApi('checkin');
  organizer = await api.login('organizer@example.com');
  volunteer = await api.login('volunteer@example.com');
  volunteer2 = await api.login('volunteer2@example.com');
  attendee = await api.login('attendee@example.com');
  other = (await api.signUp('other-organizer@example.com', 'organizer', '01811111111')).token;
  ({ token: outsider, user: outsiderUser } = await api.signUp('outsider@example.com', 'volunteer', '01822222222'));
});
after(() => api.stop());

const expectError = (result, status, code) => assert.deepEqual([result.status, result.code], [status, code], result.text);
const scan = (token, qrToken, eventId = CONFERENCE) => api.call('POST', `/events/${eventId}/checkin`, { token, body: { qrToken } });
const search = (q, token = volunteer) => api.call('GET', `/events/${CONFERENCE}/checkin/search?q=${encodeURIComponent(q)}`, { token });
const stats = async (token = volunteer) => (await api.call('GET', `/events/${CONFERENCE}/checkin/stats`, { token })).data;

async function ticketOf(email) {
  const [[row]] = await api.db.query(
    'SELECT r.id, r.qr_token FROM registrations r JOIN users u ON u.id = r.user_id WHERE u.email = ? AND r.event_id = ?',
    [email, CONFERENCE],
  );
  return row;
}

/** A published event of the other organizer with one registration of the demo attendee. */
async function otherEvent() {
  const [event] = await api.db.query(
    "INSERT INTO events (organizer_id, title, venue, start_date, end_date, contact_email, status) SELECT id, 'Other Event', 'Dhaka', '2030-07-01', '2030-07-01', 'o@example.com', 'published' FROM users WHERE email = 'other-organizer@example.com'",
  );
  const token = randomUUID();
  const [registration] = await api.db.query(
    "INSERT INTO registrations (event_id, user_id, qr_token) SELECT ?, id, ? FROM users WHERE email = 'attendee@example.com'",
    [event.insertId, token],
  );
  return { id: event.insertId, qrToken: token, registrationId: registration.insertId };
}

test('a valid ticket is checked in once, the second scan shows the first check-in', async () => {
  const { qr_token: qr } = await ticketOf('attendee@example.com');
  const first = await scan(volunteer, qr);
  assert.equal(first.status, 200, first.text);
  const { ticket } = first.data;
  assert.deepEqual([ticket.attendee.name, ticket.checked_in_by, ticket.by_me, ticket.sessions.length], ['Nafisa Rahman', 'Sabbir Ahmed', true, 5]);
  assert.match(ticket.code, /^AYJ-2030-0001$/);
  assert.deepEqual(first.data.stats, { registered: 8, checkedIn: 1 });
  assert.equal(first.text.includes(qr), false);

  const second = await scan(volunteer2, qr);
  expectError(second, 409, 'ALREADY_CHECKED_IN');
  const details = second.data.error.details.ticket;
  assert.deepEqual([details.attendee.name, details.checked_in_by, details.by_me], ['Nafisa Rahman', 'Sabbir Ahmed', false]);
  assert.equal(details.checked_in_at, ticket.checked_in_at);
  assert.deepEqual(await stats(), { registered: 8, checkedIn: 1 });
});

test('two volunteers scan the same ticket at the same moment: only one succeeds', async () => {
  for (const email of ['attendee2@example.com', 'attendee3@example.com', 'attendee4@example.com']) {
    const { qr_token: qr } = await ticketOf(email);
    const results = await Promise.all([volunteer, volunteer2, volunteer, volunteer2].map((token) => scan(token, qr)));
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409, 409]);
  }
});

test('unknown, cancelled and foreign tickets are refused', async () => {
  for (const code of [randomUUID(), 'hello', 'https://example.com', '1', "' OR 1=1 --"]) expectError(await scan(volunteer, code), 404, 'INVALID_TICKET');
  expectError(await scan(volunteer, ''), 400, 'VALIDATION_ERROR');
  expectError(await scan(volunteer, undefined), 400, 'VALIDATION_ERROR');
  expectError(await scan(volunteer, 'x'.repeat(501)), 400, 'VALIDATION_ERROR');

  const { id, qr_token: qr } = await ticketOf('attendee5@example.com');
  await api.db.query("UPDATE registrations SET status = 'cancelled' WHERE id = ?", [id]);
  const cancelled = await scan(volunteer, qr);
  expectError(cancelled, 404, 'INVALID_TICKET');
  assert.match(cancelled.data.error.message, /cancelled/);
  expectError(await api.call('POST', `/registrations/${id}/checkin`, { token: volunteer }), 404, 'INVALID_TICKET');
  await api.db.query("UPDATE registrations SET status = 'registered' WHERE id = ?", [id]);

  const foreign = await otherEvent();
  const wrong = await scan(volunteer, foreign.qrToken);
  expectError(wrong, 409, 'WRONG_EVENT');
  assert.deepEqual(wrong.data.error.details, { event: 'Other Event' }); // nothing about the person
  expectError(await api.call('POST', `/registrations/${foreign.registrationId}/checkin`, { token: volunteer }), 403, 'NOT_ASSIGNED');
});

test('only assigned volunteers can check people in', async () => {
  const { id, qr_token: qr } = await ticketOf('attendee6@example.com');
  expectError(await scan(undefined, qr), 401, 'UNAUTHORIZED');
  expectError(await scan(attendee, qr), 403, 'FORBIDDEN');
  expectError(await scan(organizer, qr), 403, 'FORBIDDEN');
  expectError(await scan(outsider, qr), 403, 'NOT_ASSIGNED');
  expectError(await api.call('POST', `/registrations/${id}/checkin`, { token: outsider }), 403, 'NOT_ASSIGNED');
  expectError(await search('rahman', outsider), 403, 'NOT_ASSIGNED');
  expectError(await api.call('GET', `/events/${CONFERENCE}/checkin/stats`, { token: outsider }), 403, 'NOT_ASSIGNED');
  expectError(await api.call('GET', `/events/${CONFERENCE}/checkin/stats`, { token: other }), 403, 'NOT_ASSIGNED');
  expectError(await api.call('GET', `/events/${CONFERENCE}/checkin/stats`, { token: attendee }), 403, 'FORBIDDEN');
  assert.equal((await stats(organizer)).registered, 8);
  expectError(await scan(volunteer, qr, 999), 404, 'NOT_FOUND');
  expectError(await scan(volunteer, qr, DRAFT), 404, 'NOT_FOUND');
  assert.equal((await ticketOf('attendee6@example.com')).checked_in_at, undefined);
});

test('manual check-in: search by name, email, phone and ticket code', async () => {
  const names = async (q) => (await search(q)).data.attendees.map((a) => a.name);
  assert.deepEqual(await names('rahman'), ['Ayesha Rahman', 'Mizanur Rahman', 'Nafisa Rahman']);
  assert.deepEqual(await names('ATTENDEE7@'), ['Rakibul Islam']);
  assert.deepEqual(await names('মেহেদী'), ['মেহেদী হাসান']);
  for (const phone of ['01700000007', '+880 1700-000007', '8801700000007']) assert.deepEqual(await names(phone), ['Ayesha Rahman'], phone);
  assert.deepEqual(await names('ayj-2030-0001'), ['Nafisa Rahman']);
  for (const q of ['', 'a', '%%', '__', 'farhana']) assert.deepEqual(await names(q), [], q); // Farhana is not registered

  const [person] = (await search('rakibul')).data.attendees;
  assert.equal(person.phone, '017•• •••010');
  assert.equal(JSON.stringify(person).includes('01700000010'), false);
  assert.equal('qr_token' in person, false);

  const result = await api.call('POST', `/registrations/${person.id}/checkin`, { token: volunteer });
  assert.equal(result.status, 200, result.text);
  assert.equal(result.data.ticket.attendee.name, 'Rakibul Islam');
  expectError(await api.call('POST', `/registrations/${person.id}/checkin`, { token: volunteer }), 409, 'ALREADY_CHECKED_IN');
  expectError(await api.call('POST', '/registrations/99999/checkin', { token: volunteer }), 404, 'NOT_FOUND');
});

test('the organizer manages volunteers of the own event only', async () => {
  const path = `/events/${CONFERENCE}/volunteers`;
  const add = (email, token = organizer) => api.call('POST', path, { token, body: { email } });
  const list = (await api.call('GET', path, { token: organizer })).data.volunteers;
  assert.deepEqual(list.map((v) => v.name), ['Rafia Karim', 'Sabbir Ahmed']);
  const sabbir = list.find((v) => v.name === 'Sabbir Ahmed');
  assert.ok(sabbir.check_ins > 0 && sabbir.active && sabbir.last_check_in);

  for (const token of [other, volunteer, attendee]) {
    expectError(await api.call('GET', path, { token }), 403, 'FORBIDDEN');
    expectError(await add('outsider@example.com', token), 403, 'FORBIDDEN');
    expectError(await api.call('DELETE', `${path}/${sabbir.id}`, { token }), 403, 'FORBIDDEN');
  }
  expectError(await add('nobody@example.com'), 404, 'VOLUNTEER_NOT_FOUND');
  expectError(await add('attendee@example.com'), 404, 'VOLUNTEER_NOT_FOUND'); // wrong role
  expectError(await add('not an email'), 400, 'VALIDATION_ERROR');

  const added = await add(' Outsider@Example.com ');
  assert.equal(added.status, 201, added.text);
  assert.equal(added.data.volunteers.length, 3);
  expectError(await add('outsider@example.com'), 409, 'ALREADY_ASSIGNED');

  // removing stops the access right away, but the check-ins stay
  const { qr_token: qr } = await ticketOf('attendee6@example.com');
  assert.equal((await scan(outsider, qr)).status, 200);
  assert.equal((await api.call('DELETE', `${path}/${outsiderUser.id}`, { token: organizer })).status, 204);
  expectError(await scan(outsider, qr), 403, 'NOT_ASSIGNED');
  expectError(await api.call('DELETE', `${path}/${outsiderUser.id}`, { token: organizer }), 404, 'NOT_FOUND');
  const again = await scan(volunteer, qr);
  assert.equal(again.data.error.details.ticket.checked_in_by, 'Test Person');
});

test('the volunteer sees assigned events with counters, but no drafts', async () => {
  const mine = async (token) => (await api.call('GET', '/volunteer/events', { token })).data.events;
  const [event] = await mine(volunteer);
  assert.equal(event.title, 'Smart Computing Conference 2026');
  assert.equal(event.registered, 8);
  assert.ok(event.my_check_ins >= 2 && event.checked_in > event.my_check_ins && event.my_last_check_in);
  assert.deepEqual([event.today_start, event.first_start], [null, '2030-06-01 09:00:00']);
  await api.db.query('INSERT INTO event_volunteers (event_id, user_id) VALUES (?, ?)', [DRAFT, outsiderUser.id]);
  assert.deepEqual(await mine(outsider), []);
  expectError(await api.call('GET', '/volunteer/events', { token: organizer }), 403, 'FORBIDDEN');
});
