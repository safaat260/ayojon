import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { phoneText, toCsv } from '../src/modules/reports/csv.js';
import { startApi } from './helpers.js';

const CONFERENCE = 1;
const DRAFT = 2;
let api, organizer, other, attendee, volunteer;

before(async () => {
  api = await startApi('reports');
  organizer = await api.login('organizer@example.com');
  attendee = await api.login('attendee@example.com');
  volunteer = await api.login('volunteer@example.com');
  other = (await api.signUp('other-organizer@example.com', 'organizer', '01811111111')).token;
  await api.db.query("UPDATE registrations SET checked_in_at = '2030-06-01 09:05:00', checked_in_by = 2 WHERE id IN (1, 2)");
  await api.db.query("UPDATE registrations SET status = 'cancelled' WHERE id = 8");
});
after(() => api.stop());

const get = (path, token = organizer) => api.call('GET', `/events/${CONFERENCE}${path}`, { token });
const names = async (query) => (await get(`/attendees?${query}`)).data.attendees.map((a) => a.name);

/** A small CSV reader, so the test checks what a spreadsheet would show. */
function readCsv(text) {
  const rows = [[]];
  let value = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') value += text[++i];
      else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') {
      rows.at(-1).push(value.replace(/\r$/, ''));
      value = '';
      if (c === '\n') rows.push([]);
    } else value += c;
  }
  return rows.slice(0, -1);
}

test('only the organizer of the event sees attendees and exports', async () => {
  for (const path of ['/attendees', '/export/attendees.csv', '/export/schedule.csv']) {
    assert.equal((await get(path, other)).code, 'FORBIDDEN');
    assert.equal((await get(path, attendee)).code, 'FORBIDDEN');
    assert.equal((await get(path, volunteer)).code, 'FORBIDDEN');
    assert.equal((await get(path, null)).code, 'UNAUTHORIZED');
  }
});

test('the list has a summary, filters and search', async () => {
  const { attendees, summary, total, pages } = (await get('/attendees')).data;
  assert.deepEqual(summary, { registered: 7, checked_in: 2, cancelled: 1 });
  assert.deepEqual([attendees.length, total, pages], [7, 7, 1]);
  const nafisa = attendees.find((a) => a.name === 'Nafisa Rahman');
  assert.deepEqual([nafisa.phone, nafisa.code, nafisa.sessions.length], ['01700000004', 'AYJ-2030-0001', 5]);
  assert.equal('qr_token' in nafisa, false);

  assert.deepEqual(await names('checkedIn=yes'), ['Mizanur Rahman', 'Nafisa Rahman']);
  assert.equal((await names('checkedIn=no')).length, 5);
  assert.deepEqual(await names('sessionId=5'), ['Ayesha Rahman', 'Jannatul Ferdous', 'Mizanur Rahman', 'Rakibul Islam']);
  assert.deepEqual(await names('sessionId=5&checkedIn=yes&q=rahman'), ['Mizanur Rahman']);
  assert.deepEqual(await names('q=01700-000004'), ['Nafisa Rahman']);
  assert.deepEqual(await names('q=%25'), []);
  assert.equal((await names('sessionId=abc&checkedIn=maybe&page=-3')).length, 7);
  assert.equal((await get('/attendees?page=99')).data.page, 1);
});

test('many attendees are split into pages', async () => {
  for (let i = 0; i < 18; i++) {
    const [user] = await api.db.query("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, 'x', 'attendee')", [
      `Zed ${String(i).padStart(2, '0')}`,
      `zed${i}@example.com`,
      `0131000000${String(i).padStart(2, '0')}`.slice(0, 13),
    ]);
    await api.db.query('INSERT INTO registrations (event_id, user_id, qr_token) VALUES (?, ?, UUID())', [CONFERENCE, user.insertId]);
  }
  const first = (await get('/attendees')).data;
  const second = (await get('/attendees?page=2')).data;
  assert.deepEqual([first.attendees.length, second.attendees.length, first.pages, first.total], [20, 5, 2, 25]);
  assert.equal(new Set([...first.attendees, ...second.attendees].map((a) => a.id)).size, 25);
  await api.db.query("DELETE FROM registrations WHERE user_id IN (SELECT id FROM users WHERE name LIKE 'Zed%')");
});

test('attendees export: Bangla, BOM, phone numbers and no formulas', async () => {
  await api.db.query('UPDATE users SET name = ? WHERE email = ?', ['=HYPERLINK("http://x","a, b")', 'attendee3@example.com']);
  const result = await get('/export/attendees.csv');
  assert.equal(result.status, 200);
  assert.match(result.headers.get('content-type'), /^text\/csv; charset=utf-8/);
  assert.match(result.headers.get('content-disposition'), /^attachment; filename="?attendees\.csv"?$/);
  const bytes = Buffer.from(
    await (await fetch(`${api.base}/events/${CONFERENCE}/export/attendees.csv`, { headers: { Authorization: `Bearer ${organizer}` } })).arrayBuffer(),
  );
  assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);

  const [header, ...rows] = readCsv(bytes.subarray(3).toString('utf8'));
  assert.equal(rows.length, 7);
  assert.ok(rows.every((row) => row.length === header.length));
  const row = (email) => Object.fromEntries(header.map((key, i) => [key, rows.find((r) => r[2] === email)[i]]));
  assert.equal(row('attendee6@example.com').Name, 'মেহেদী হাসান');
  assert.equal(row('attendee3@example.com').Name, `'=HYPERLINK("http://x","a, b")`);
  const nafisa = row('attendee@example.com');
  assert.deepEqual(
    [nafisa.Phone, nafisa['Checked in'], nafisa['Checked in at'], nafisa['Checked in by'], nafisa.Sessions.split('; ').length],
    ['01700-000004', 'Yes', '2030-06-01 09:05', 'Sabbir Ahmed', 5],
  );
});

test('schedule export', async () => {
  const [header, ...rows] = readCsv((await get('/export/schedule.csv')).text.replace(/^﻿/, ''));
  assert.equal(rows.length, 10);
  const react = Object.fromEntries(header.map((key, i) => [key, rows[4][i]]));
  assert.deepEqual(
    [react.Date, react.Start, react.Session, react.Room, react['Seat limit'], react.Registered, react['Seats left'], react['Arrived at venue']],
    ['2030-06-01', '14:00', 'Workshop: Hands-on with React', 'Lab 3', '4', '4', '0', '1'],
  );
});

test('an event without attendees and sessions', async () => {
  const empty = await api.call('GET', `/events/${DRAFT}/attendees`, { token: organizer });
  assert.deepEqual([empty.data.attendees, empty.data.summary], [[], { registered: 0, checked_in: 0, cancelled: 0 }]);
  for (const name of ['attendees', 'schedule']) {
    const csv = await api.call('GET', `/events/${DRAFT}/export/${name}.csv`, { token: organizer });
    assert.equal(readCsv(csv.text.replace(/^﻿/, '')).length, 1);
  }
});

test('csv cells', () => {
  assert.equal(toCsv([['a', 1, null, undefined, 'x,y', 'say "hi"', 'two\nlines']]), '﻿a,1,,,"x,y","say ""hi""","two\nlines"\r\n');
  for (const bad of ['=1+1', '+1', '-1', '@x', '\tx']) assert.ok(toCsv([[bad]]).startsWith(`﻿'`), bad);
  assert.equal(phoneText('01712345678'), '01712-345678');
});
