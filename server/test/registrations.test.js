import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApi } from './helpers.js';

const CONFERENCE = 1;
const DRAFT = 2;
// demo sessions: 1 keynote, 2 Node.js and 3 UX at the same time, 4 cloud, 5 React workshop (full), 6 panel, 7 to 10 on day 2
const [KEYNOTE, NODE, UX, CLOUD, FULL, PANEL, DATA, GIT] = [1, 2, 3, 4, 5, 6, 7, 8];

let api, organizer, volunteer, demo;
let counter = 0;

before(async () => {
  api = await startApi('registrations');
  organizer = await api.login('organizer@example.com');
  volunteer = await api.login('volunteer@example.com');
  demo = await api.login('attendee@example.com');
});
after(() => api.stop());

const expectError = (result, status, code) => assert.deepEqual([result.status, result.code], [status, code], result.text);
const setEvent = (sql, values = []) => api.db.query(`UPDATE events SET ${sql} WHERE id = ${CONFERENCE}`, values);
const register = (token, sessionIds, eventId = CONFERENCE) => api.call('POST', `/events/${eventId}/register`, { token, body: { sessionIds } });
const change = (token, id, sessionIds) => api.call('PUT', `/registrations/${id}/sessions`, { token, body: { sessionIds } });
const cancel = (token, id) => api.call('DELETE', `/registrations/${id}`, { token });

async function newAttendee() {
  counter += 1;
  return (await api.signUp(`new${counter}@example.com`, 'attendee', `0190000${String(counter).padStart(4, '0')}`)).token;
}
async function seatsTaken(sessionId) {
  const { sessions } = (await api.call('GET', `/events/${CONFERENCE}`)).data.event;
  return sessions.find((s) => s.id === sessionId).taken;
}

test('register saves the sessions, gives a QR token and sends an email', async () => {
  await api.takeEmails(0);
  const token = await newAttendee();
  const result = await register(token, [KEYNOTE, UX, DATA]);
  assert.equal(result.status, 201, result.text);
  const { registration, emailed } = result.data;
  assert.match(registration.qr_token, /^[0-9a-f-]{36}$/);
  assert.deepEqual(registration.sessions.map((s) => s.id), [KEYNOTE, UX, DATA]);
  assert.equal(registration.attendee.email, `new${counter}@example.com`);
  assert.equal(emailed, true);
  const [email] = await api.takeEmails(1);
  assert.deepEqual(email.to, [`new${counter}@example.com`]);
  assert.match(email.raw, /Registration confirmed/);
});

test('only attendees can register', async () => {
  expectError(await register(undefined, [KEYNOTE]), 401, 'UNAUTHORIZED');
  expectError(await register(organizer, [KEYNOTE]), 403, 'FORBIDDEN');
  expectError(await register(volunteer, [KEYNOTE]), 403, 'FORBIDDEN');
});

test('wrong input is refused', async () => {
  const token = await newAttendee();
  for (const ids of [[], undefined, 'x', [0], [-1], ['abc'], [1.5]]) expectError(await register(token, ids), 400, 'VALIDATION_ERROR');
  expectError(await register(token, [KEYNOTE, 99999]), 400, 'VALIDATION_ERROR');
  expectError(await register(token, [KEYNOTE], 999), 404, 'NOT_FOUND');
  expectError(await register(token, [KEYNOTE], DRAFT), 404, 'NOT_FOUND');
  assert.deepEqual((await api.call('GET', '/me/registrations', { token })).data.registrations, []);
});

test('the same session twice counts once', async () => {
  const token = await newAttendee();
  const result = await register(token, [KEYNOTE, KEYNOTE]);
  assert.deepEqual(result.data.registration.sessions.map((s) => s.id), [KEYNOTE]);
});

test('registering twice is refused', async () => {
  expectError(await register(demo, [PANEL]), 409, 'ALREADY_REGISTERED');
  const token = await newAttendee();
  const results = await Promise.all([register(token, [KEYNOTE]), register(token, [KEYNOTE]), register(token, [KEYNOTE])]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
});

test('sessions at the same time are refused, also with a partial overlap', async () => {
  const token = await newAttendee();
  const result = await register(token, [NODE, UX]);
  expectError(result, 409, 'TIME_CLASH');
  assert.deepEqual(result.data.error.details.sessionIds, [NODE, UX]);

  await api.db.query("UPDATE sessions SET start_time = '2030-06-01 10:45:00' WHERE id = ?", [CLOUD]);
  expectError(await register(token, [NODE, CLOUD]), 409, 'TIME_CLASH');
  await api.db.query("UPDATE sessions SET start_time = '2030-06-01 11:00:00' WHERE id = ?", [CLOUD]);
  assert.equal((await register(token, [NODE, CLOUD])).status, 201); // one ends when the other starts
  await api.db.query("UPDATE sessions SET start_time = '2030-06-01 11:15:00' WHERE id = ?", [CLOUD]);
});

test('a full session is refused and nothing is saved', async () => {
  const token = await newAttendee();
  const before = await seatsTaken(KEYNOTE);
  const result = await register(token, [KEYNOTE, FULL]);
  expectError(result, 409, 'SESSION_FULL');
  assert.deepEqual(result.data.error.details.sessionIds, [FULL]);
  assert.equal(await seatsTaken(KEYNOTE), before);
});

test('two people take the last seat at the same time: only one gets it', async () => {
  for (let round = 0; round < 5; round++) {
    await api.db.query('UPDATE sessions SET seat_limit = ? WHERE id = ?', [(await seatsTaken(GIT)) + 1, GIT]);
    const tokens = [await newAttendee(), await newAttendee()];
    const results = await Promise.all(tokens.map((t) => register(t, [GIT])));
    assert.deepEqual(results.map((r) => r.code ?? 'OK').sort(), ['OK', 'SESSION_FULL'], JSON.stringify(results.map((r) => r.text)));
  }
});

test('many people at the same time never go over the limit', async () => {
  const taken = await seatsTaken(PANEL);
  await api.db.query('UPDATE sessions SET seat_limit = ? WHERE id = ?', [taken + 3, PANEL]);
  const tokens = [];
  for (let i = 0; i < 12; i++) tokens.push(await newAttendee());
  // some also pick another session, in a different order, and the organizer edits the session meanwhile
  const work = tokens.map((t, i) => register(t, i % 2 ? [PANEL, DATA] : [DATA, PANEL]));
  const [[session]] = await api.db.query('SELECT * FROM sessions WHERE id = ?', [PANEL]);
  const edit = api.call('PUT', `/sessions/${PANEL}`, {
    token: organizer,
    body: { title: session.title, speaker: session.speaker, room_id: session.room_id, start_time: session.start_time, end_time: session.end_time, seat_limit: taken + 3 },
  });
  const results = await Promise.all(work);
  assert.equal((await edit).status, 200);
  assert.equal(results.filter((r) => r.status === 201).length, 3);
  assert.equal(results.filter((r) => r.code === 'SESSION_FULL').length, 9, JSON.stringify(results.map((r) => r.text)));
  assert.equal(await seatsTaken(PANEL), taken + 3);
});

test('registration closes after the deadline, when the event is closed and when it is over', async () => {
  const token = await newAttendee();
  const later = await newAttendee();
  const { id } = (await register(later, [KEYNOTE])).data.registration;
  for (const [sql, undo] of [
    ["registration_deadline = '2020-01-01 00:00:00'", "registration_deadline = '2030-05-31 23:59:00'"],
    ["status = 'closed'", "status = 'published'"],
    ["start_date = '2020-01-01', end_date = '2020-01-02'", "end_date = '2030-06-02', start_date = '2030-06-01'"],
  ]) {
    await setEvent(sql);
    expectError(await register(token, [KEYNOTE]), 409, 'REGISTRATION_CLOSED');
    expectError(await change(later, id, [PANEL]), 409, 'REGISTRATION_CLOSED');
    await setEvent(undo);
  }
  assert.equal((await register(token, [KEYNOTE])).status, 201);
});

test('a session that has started cannot be picked', async () => {
  const token = await newAttendee();
  await api.db.query("UPDATE sessions SET start_time = '2020-01-01 09:00:00', end_time = '2020-01-01 10:00:00' WHERE id = ?", [UX]);
  expectError(await register(token, [UX]), 409, 'SESSION_STARTED');
  await api.db.query("UPDATE sessions SET start_time = '2030-06-01 10:00:00', end_time = '2030-06-01 11:00:00' WHERE id = ?", [UX]);
});

test('my registrations and tickets are private', async () => {
  const { registrations } = (await api.call('GET', '/me/registrations', { token: demo })).data;
  assert.equal(registrations.length, 1);
  assert.deepEqual([...registrations[0].session_ids].sort(), [1, 3, 4, 7, 9]);
  assert.equal(registrations[0].registration_open, true);
  assert.equal('qr_token' in registrations[0], false);

  const { id } = registrations[0];
  const ticket = (await api.call('GET', `/registrations/${id}`, { token: demo })).data.registration;
  assert.equal(ticket.sessions.length, 5);
  assert.ok(ticket.qr_token);
  const other = await newAttendee();
  expectError(await api.call('GET', `/registrations/${id}`, { token: other }), 404, 'NOT_FOUND');
  expectError(await change(other, id, [KEYNOTE]), 404, 'NOT_FOUND');
  expectError(await cancel(other, id), 404, 'NOT_FOUND');
  expectError(await api.call('GET', `/registrations/${id}`), 401, 'UNAUTHORIZED');
  expectError(await api.call('GET', `/registrations/${id}`, { token: organizer }), 403, 'FORBIDDEN');
});

test('changing sessions keeps a seat in a full session and frees the old one', async () => {
  const { registrations } = (await api.call('GET', '/me/registrations', { token: await api.login('attendee2@example.com') })).data;
  const token = await api.login('attendee2@example.com'); // has the full workshop
  const { id } = registrations[0];
  const keynote = await seatsTaken(KEYNOTE);

  const result = await change(token, id, [FULL, NODE]);
  assert.equal(result.status, 200, result.text);
  assert.deepEqual(result.data.registration.sessions.map((s) => s.id), [NODE, FULL]);
  assert.equal(await seatsTaken(KEYNOTE), keynote - 1);
  assert.equal(await seatsTaken(FULL), 4);

  expectError(await change(token, id, [NODE, UX]), 409, 'TIME_CLASH');
  expectError(await change(token, id, []), 400, 'VALIDATION_ERROR');
  assert.equal((await change(token, id, [NODE])).status, 200); // gives the workshop seat away
  expectError(await register(await newAttendee(), [FULL, NODE, UX]), 409, 'TIME_CLASH');
  assert.equal((await register(await newAttendee(), [FULL])).status, 201);
  expectError(await change(token, id, [NODE, FULL]), 409, 'SESSION_FULL'); // and cannot take it back
});

test('cancel frees the seats, registering again gives a new QR code', async () => {
  const token = await newAttendee();
  const first = (await register(token, [KEYNOTE, DATA])).data.registration;
  const taken = await seatsTaken(KEYNOTE);
  assert.equal((await cancel(token, first.id)).status, 204);
  assert.equal((await cancel(token, first.id)).status, 204); // again changes nothing
  assert.equal(await seatsTaken(KEYNOTE), taken - 1);

  const cancelled = (await api.call('GET', `/registrations/${first.id}`, { token })).data.registration;
  assert.deepEqual([cancelled.status, cancelled.qr_token], ['cancelled', null]);
  expectError(await change(token, first.id, [PANEL]), 409, 'REGISTRATION_CANCELLED');

  const again = (await register(token, [DATA])).data.registration;
  assert.equal(again.id, first.id);
  assert.notEqual(again.qr_token, first.qr_token);
  assert.deepEqual(again.sessions.map((s) => s.id), [DATA]);
});

test('a checked-in ticket and an event that is over cannot be cancelled', async () => {
  const token = await newAttendee();
  const { id } = (await register(token, [KEYNOTE])).data.registration;
  await api.db.query('UPDATE registrations SET checked_in_at = NOW() WHERE id = ?', [id]);
  expectError(await cancel(token, id), 409, 'ALREADY_CHECKED_IN');
  await api.db.query('UPDATE registrations SET checked_in_at = NULL WHERE id = ?', [id]);
  await setEvent("start_date = '2020-01-01', end_date = '2020-01-02'");
  expectError(await cancel(token, id), 409, 'REGISTRATION_CLOSED');
  await setEvent("end_date = '2030-06-02', start_date = '2030-06-01'");
  await setEvent("registration_deadline = '2020-01-01 00:00:00'");
  assert.equal((await cancel(token, id)).status, 204); // allowed after the deadline
  await setEvent("registration_deadline = '2030-05-31 23:59:00'");
});
