import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApi } from './helpers.js';

let api, organizer, other, attendee;
const CONFERENCE = 1;
const DRAFT = 2;

const eventData = {
  title: 'Test Conference',
  description: '',
  venue: 'Dhaka',
  start_date: '2027-03-01',
  end_date: '2027-03-02',
  registration_deadline: '2027-02-28T23:59',
  contact_email: 'Help@Example.com',
  extra_info: 'বাংলা তথ্য',
  rooms: [{ name: 'Hall', capacity: 50 }, { name: 'Lab', capacity: 20 }],
};
const { rooms: _rooms, ...updateData } = eventData;

before(async () => {
  api = await startApi('events');
  organizer = await api.login('organizer@example.com');
  attendee = await api.login('attendee@example.com');
  other = (await api.signUp('other-organizer@example.com', 'organizer', '01811111111')).token;
});
after(() => api.stop());

const expectError = (result, status, code) => assert.deepEqual([result.status, result.code], [status, code], result.text);

async function createEvent(changes = {}) {
  const result = await api.call('POST', '/events', { token: organizer, body: { ...eventData, ...changes } });
  assert.equal(result.status, 201, result.text);
  return result.data.event;
}
async function addSession(event, changes = {}) {
  return api.call('POST', `/events/${event.id}/sessions`, {
    token: organizer,
    body: { title: 'Talk', room_id: event.rooms[0].id, start_time: '2027-03-01T10:00', end_time: '2027-03-01T11:00', seat_limit: 10, ...changes },
  });
}

test('public list shows published events only and supports search', async () => {
  const all = (await api.call('GET', '/events')).data.events;
  assert.deepEqual(all.map((e) => e.title), ['Smart Computing Conference 2026']);
  assert.equal(all[0].session_count, 10);
  assert.equal((await api.call('GET', '/events?q=ashulia')).data.events.length, 1);
  assert.equal((await api.call('GET', '/events?q=%25')).data.events.length, 0);
  assert.equal((await api.call('GET', "/events?q=' OR 1=1 --")).data.events.length, 0);
});

test('event details show seats, but chatbot notes only to the organizer', async () => {
  const guest = (await api.call('GET', `/events/${CONFERENCE}`)).data.event;
  assert.equal(guest.sessions.length, 10);
  const workshop = guest.sessions.find((s) => s.title.includes('React'));
  assert.deepEqual([workshop.taken, workshop.seats_left], [4, 0]);
  for (const key of ['extra_info', 'organizer_id', 'volunteer_count']) assert.equal(key in guest, false, key);
  const mine = (await api.call('GET', `/events/${CONFERENCE}`, { token: organizer })).data.event;
  assert.match(mine.extra_info, /parking/);
  assert.equal(mine.is_owner, true);
  assert.equal('extra_info' in (await api.call('GET', `/events/${CONFERENCE}`, { token: other })).data.event, false);
});

test('drafts are hidden from everyone else', async () => {
  for (const token of [undefined, attendee, other]) expectError(await api.call('GET', `/events/${DRAFT}`, { token }), 404, 'NOT_FOUND');
  assert.equal((await api.call('GET', `/events/${DRAFT}`, { token: organizer })).status, 200);
  for (const id of ['abc', '0', '-1', '1e3', '99999999999']) expectError(await api.call('GET', `/events/${id}`), 404, 'NOT_FOUND');
});

test('only organizers can create events', async () => {
  expectError(await api.call('POST', '/events', { body: eventData }), 401, 'UNAUTHORIZED');
  expectError(await api.call('POST', '/events', { token: attendee, body: eventData }), 403, 'FORBIDDEN');
});

test('create saves the event, rooms and Bangla text as a draft', async () => {
  const event = await createEvent();
  assert.equal(event.status, 'draft');
  assert.equal(event.extra_info, 'বাংলা তথ্য');
  assert.equal(event.contact_email, 'help@example.com');
  assert.equal(event.registration_deadline, '2027-02-28 23:59:00');
  assert.equal(event.description, null);
  assert.deepEqual(event.rooms.map((r) => [r.name, r.capacity]), [['Hall', 50], ['Lab', 20]]);
});

test('wrong event data is refused with the field name', async () => {
  const cases = [
    [{ title: ' ' }, 'title'],
    [{ start_date: '2027-02-30' }, 'start_date'],
    [{ end_date: '2027-02-28' }, 'end_date'],
    [{ registration_deadline: '2027-03-05T10:00' }, 'registration_deadline'],
    [{ contact_email: 'nope' }, 'contact_email'],
    [{ rooms: [{ name: 'A', capacity: 0 }] }, 'rooms.0.capacity'],
  ];
  for (const [changes, field] of cases) {
    const result = await api.call('POST', '/events', { token: organizer, body: { ...eventData, ...changes } });
    expectError(result, 400, 'VALIDATION_ERROR');
    assert.ok(result.data.error.details[field], `${field}: ${result.text}`);
  }
});

test('another organizer cannot touch the event', async () => {
  const event = await createEvent();
  const session = (await addSession(event)).data.session;
  const room = event.rooms[0];
  const calls = [
    ['PUT', `/events/${event.id}`, updateData],
    ['PATCH', `/events/${event.id}/status`, { status: 'closed' }],
    ['DELETE', `/events/${event.id}`],
    ['GET', `/organizer/events/${event.id}/stats`],
    ['POST', `/events/${event.id}/rooms`, { name: 'X', capacity: 5 }],
    ['PUT', `/rooms/${room.id}`, { name: 'X', capacity: 5 }],
    ['DELETE', `/rooms/${room.id}`],
    ['POST', `/events/${event.id}/sessions`, { title: 'Talk', room_id: room.id, start_time: '2027-03-01T12:00', end_time: '2027-03-01T13:00', seat_limit: 5 }],
    ['PUT', `/sessions/${session.id}`, { title: 'Talk', room_id: room.id, start_time: '2027-03-01T12:00', end_time: '2027-03-01T13:00', seat_limit: 5 }],
    ['DELETE', `/sessions/${session.id}`],
  ];
  for (const [method, path, body] of calls) expectError(await api.call(method, path, { token: other, body }), 403, 'FORBIDDEN');
});

test('publishing needs a room and a session', async () => {
  const event = await createEvent({ rooms: [] });
  const publish = () => api.call('PATCH', `/events/${event.id}/status`, { token: organizer, body: { status: 'published' } });
  expectError(await publish(), 409, 'NOT_READY');
  const room = (await api.call('POST', `/events/${event.id}/rooms`, { token: organizer, body: { name: 'Hall', capacity: 30 } })).data.room;
  expectError(await publish(), 409, 'NOT_READY');
  const session = (await addSession({ ...event, rooms: [room] })).data.session;
  assert.equal((await publish()).data.event.status, 'published');
  expectError(await api.call('DELETE', `/sessions/${session.id}`, { token: organizer }), 409, 'NOT_READY');
  assert.equal((await api.call('PATCH', `/events/${event.id}/status`, { token: organizer, body: { status: 'draft' } })).status, 200);
});

test('an event with registrations cannot be deleted or returned to draft', async () => {
  expectError(await api.call('DELETE', `/events/${CONFERENCE}`, { token: organizer }), 409, 'HAS_REGISTRATIONS');
  expectError(await api.call('PATCH', `/events/${CONFERENCE}/status`, { token: organizer, body: { status: 'draft' } }), 409, 'HAS_REGISTRATIONS');
});

test('an event with rooms and sessions can be deleted', async () => {
  const event = await createEvent();
  await addSession(event);
  assert.equal((await api.call('DELETE', `/events/${event.id}`, { token: organizer })).status, 204);
  const [[left]] = await api.db.query(`SELECT (SELECT COUNT(*) FROM rooms WHERE event_id = ${event.id}) + (SELECT COUNT(*) FROM sessions WHERE event_id = ${event.id}) AS n`);
  assert.equal(left.n, 0);
});

test('new dates must still contain every session', async () => {
  const event = await createEvent();
  await addSession(event);
  const move = { ...updateData, start_date: '2027-03-02', end_date: '2027-03-03' };
  expectError(await api.call('PUT', `/events/${event.id}`, { token: organizer, body: move }), 400, 'INVALID_TIME');
});

test('a room with sessions cannot be deleted', async () => {
  const event = await createEvent();
  await addSession(event);
  expectError(await api.call('DELETE', `/rooms/${event.rooms[0].id}`, { token: organizer }), 409, 'ROOM_IN_USE');
  assert.equal((await api.call('DELETE', `/rooms/${event.rooms[1].id}`, { token: organizer })).status, 204);
});

test('session times are checked', async () => {
  const event = await createEvent();
  expectError(await addSession(event, { start_time: '2027-03-01T11:00', end_time: '2027-03-01T11:00' }), 400, 'INVALID_TIME');
  expectError(await addSession(event, { start_time: '2027-03-03T10:00', end_time: '2027-03-03T11:00' }), 400, 'INVALID_TIME');
  expectError(await addSession(event, { start_time: '2027-03-01T25:00' }), 400, 'VALIDATION_ERROR');
  expectError(await addSession(event, { seat_limit: 0 }), 400, 'VALIDATION_ERROR');
  const foreign = await addSession(event, { room_id: 1 });
  expectError(foreign, 400, 'VALIDATION_ERROR');
  assert.ok(foreign.data.error.details.room_id);
});

test('two sessions cannot use one room at the same time', async () => {
  const event = await createEvent();
  assert.equal((await addSession(event)).status, 201);
  expectError(await addSession(event, { start_time: '2027-03-01T10:30', end_time: '2027-03-01T11:30' }), 409, 'ROOM_CLASH');
  assert.equal((await addSession(event, { start_time: '2027-03-01T11:00', end_time: '2027-03-01T12:00' })).status, 201, 'back to back is fine');
  assert.equal((await addSession(event, { room_id: event.rooms[1].id })).status, 201, 'another room is fine');
});

test('two requests at the same moment cannot book one room twice', async () => {
  const event = await createEvent();
  const results = await Promise.all(Array.from({ length: 6 }, () => addSession(event)));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409, 409, 409, 409]);
});

test('changing a session emails the people who picked it, and only them', async () => {
  const { sessions } = (await api.call('GET', `/events/${CONFERENCE}`)).data.event;
  const s = sessions.find((x) => x.title === 'Mobile-first Design');
  const body = { title: s.title, speaker: s.speaker, description: s.description, room_id: s.room_id, start_time: s.start_time, end_time: s.end_time, seat_limit: 70 };
  const quiet = await api.call('PUT', `/sessions/${s.id}`, { token: organizer, body });
  assert.equal(quiet.data.notified, 0, 'a new seat limit is not emailed');

  const result = await api.call('PUT', `/sessions/${s.id}`, { token: organizer, body: { ...body, title: 'Design <b>&</b> Code', start_time: '2030-06-02T13:30', end_time: '2030-06-02T14:30' } });
  assert.equal(result.status, 200, result.text);
  assert.equal(result.data.notified, 2);
  const emails = await api.takeEmails(2);
  assert.deepEqual(emails.map((e) => e.to).sort(), [['attendee7@example.com'], ['attendee@example.com']]);
  assert.match(emails[0].raw, /was Sun, 2 Jun 2030, 14:00 to 15:00/);
  assert.match(emails[0].raw.replace(/=\n/g, ''), /Design &lt;b&gt;&amp;&lt;\/b&gt; Code/);
});

test('seat limit cannot go below the people already registered', async () => {
  const { sessions } = (await api.call('GET', `/events/${CONFERENCE}`)).data.event;
  const s = sessions.find((x) => x.title.startsWith('Opening'));
  const body = { title: s.title, speaker: s.speaker, room_id: s.room_id, start_time: s.start_time, end_time: s.end_time };
  expectError(await api.call('PUT', `/sessions/${s.id}`, { token: organizer, body: { ...body, seat_limit: 7 } }), 409, 'SEAT_LIMIT_TOO_LOW');
  assert.equal((await api.call('PUT', `/sessions/${s.id}`, { token: organizer, body: { ...body, seat_limit: 8 } })).status, 200);
});

test('moving a session reports attendees who now have a clash', async () => {
  const { sessions } = (await api.call('GET', `/events/${CONFERENCE}`)).data.event;
  const s = sessions.find((x) => x.title === 'Cloud Security Basics');
  const body = { title: s.title, speaker: s.speaker, room_id: s.room_id, start_time: '2030-06-02T09:30', end_time: '2030-06-02T10:30', seat_limit: s.seat_limit };
  const result = await api.call('PUT', `/sessions/${s.id}`, { token: organizer, body });
  assert.deepEqual([result.data.notified, result.data.clashing], [4, 4], result.text);
  await api.takeEmails(4);
});

test('deleting a session emails the people who picked it', async () => {
  const { sessions } = (await api.call('GET', `/events/${CONFERENCE}`)).data.event;
  const s = sessions.find((x) => x.title.startsWith('UX Research'));
  const result = await api.call('DELETE', `/sessions/${s.id}`, { token: organizer });
  assert.deepEqual([result.status, result.data.notified], [200, 3]);
  const emails = await api.takeEmails(3);
  assert.equal(emails.length, 3);
  assert.match(emails[0].raw, /Subject: Session cancelled: UX Research on a Budget/);
});

test('cancelled registrations free their seats and get no email', async () => {
  await api.db.query(`UPDATE registrations SET status = 'cancelled' WHERE user_id = (SELECT id FROM users WHERE email = 'attendee2@example.com')`);
  const { sessions } = (await api.call('GET', `/events/${CONFERENCE}`)).data.event;
  const workshop = sessions.find((x) => x.title.includes('React'));
  assert.deepEqual([workshop.taken, workshop.seats_left], [3, 1]);
});

test('organizer list and statistics', async () => {
  const { events } = (await api.call('GET', '/organizer/events', { token: organizer })).data;
  const conference = events.find((e) => e.id === CONFERENCE);
  assert.deepEqual([conference.registration_count, conference.checked_in_count, conference.volunteer_count], [7, 0, 2]);
  assert.equal((await api.call('GET', '/organizer/events', { token: other })).data.events.length, 0);

  await api.db.query('UPDATE registrations SET checked_in_at = NOW(), checked_in_by = 2 WHERE user_id = 4');
  const stats = (await api.call('GET', `/organizer/events/${CONFERENCE}/stats`, { token: organizer })).data;
  assert.equal(stats.sessions[0].checked_in, 1);
  assert.deepEqual([stats.activity[0].type, stats.activity[0].name, stats.activity[0].volunteer], ['checked_in', 'Nafisa Rahman', 'Sabbir Ahmed']);
});
