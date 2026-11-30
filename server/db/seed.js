/* Demo data for local development. All people and emails are invented (example.com). */
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';

export const DEMO_PASSWORD = 'Demo12345';

const USERS = [
  ['Arif Hossain', 'organizer@example.com', '01700000001', 'organizer'],
  ['Sabbir Ahmed', 'volunteer@example.com', '01700000002', 'volunteer'],
  ['Rafia Karim', 'volunteer2@example.com', '01700000003', 'volunteer'],
  ['Nafisa Rahman', 'attendee@example.com', '01700000004', 'attendee'],
  ['Mizanur Rahman', 'attendee2@example.com', '01700000005', 'attendee'],
  ['Tahmid Hasan', 'attendee3@example.com', '01700000006', 'attendee'],
  ['Ayesha Rahman', 'attendee4@example.com', '01700000007', 'attendee'],
  ['Jannatul Ferdous', 'attendee5@example.com', '01700000008', 'attendee'],
  ['মেহেদী হাসান', 'attendee6@example.com', '01700000009', 'attendee'],
  ['Rakibul Islam', 'attendee7@example.com', '01700000010', 'attendee'],
  ['Sheikh Mahfuz', 'attendee8@example.com', '01700000011', 'attendee'],
  ['Farhana Yasmin', 'attendee9@example.com', '01700000012', 'attendee'],
  ['Imtiaz Kabir', 'attendee10@example.com', '01700000013', 'attendee'],
];

// title, speaker, room, start, end, seat limit (times are "day of the event" + time)
const SESSIONS = [
  ['Opening Keynote: The Future of AI in Bangladesh', 'Dr. Nusrat Jahan', 'Main Hall', '1 09:00', '1 09:45', 300],
  ['Building Scalable Web Apps with Node.js', 'Mahmudul Karim', 'Room 101', '1 10:00', '1 11:00', 60],
  ['UX Research on a Budget', 'Farzana Akter', 'Lab 3', '1 10:00', '1 11:00', 40],
  ['Cloud Security Basics', 'Imran Chowdhury', 'Room 101', '1 11:15', '1 12:15', 60],
  // small on purpose: four attendees pick it, so it is already full
  ['Workshop: Hands-on with React', 'Sadia Islam', 'Lab 3', '1 14:00', '1 15:30', 4],
  ['Panel: Careers in Software', 'Industry panel', 'Main Hall', '1 15:45', '1 16:30', 300],
  ['Data Science for Social Good', 'Dr. Kamrul Hasan', 'Main Hall', '2 09:30', '2 10:30', 300],
  ['Workshop: Git & GitHub for Teams', 'Rafiq Ahmed', 'Lab 3', '2 11:00', '2 12:30', 40],
  ['Mobile-first Design', 'Tasnim Sultana', 'Room 101', '2 14:00', '2 15:00', 60],
  ['Closing & Awards', 'Organizing Committee', 'Main Hall', '2 15:30', '2 16:00', 300],
];

// attendee number -> session numbers (both start at 1, no clashes)
const PICKS = {
  1: [1, 3, 4, 7, 9],
  2: [1, 2, 5],
  3: [1, 2, 4, 7],
  4: [1, 3, 5, 8],
  5: [1, 2, 4, 5, 6, 7],
  6: [1, 3],
  7: [1, 5, 7, 9, 10],
  8: [1, 2, 4, 6, 7, 10],
};

/** "2026-12-12" + 2 days -> "2026-12-14" */
function addDays(date, days) {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());

/** The demo conference starts one week from today, so it never looks out of date. */
export async function seed(connection, startDate = addDays(today(), 7)) {
  const at = (value) => `${addDays(startDate, Number(value[0]) - 1)}${value.slice(1)}:00`;
  const insert = async (sql, values) => (await connection.execute(sql, values))[0].insertId;
  await connection.beginTransaction();
  try {
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const userIds = [];
    for (const [name, email, phone, role] of USERS) {
      userIds.push(
        await insert('INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)', [name, email, phone, hash, role]),
      );
    }
    const [organizer, volunteer, volunteer2, ...attendees] = userIds;

    const eventSql = `INSERT INTO events (organizer_id, title, description, venue, start_date, end_date,
      registration_deadline, contact_email, extra_info, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    const conference = await insert(eventSql, [
      organizer,
      'Smart Computing Conference 2026',
      'A two-day conference on AI, web development, cloud security and design, with keynotes, hands-on workshops and a career panel.',
      'Daffodil Smart City, Ashulia, Dhaka',
      startDate,
      addDays(startDate, 1),
      `${addDays(startDate, -1)} 23:59:00`,
      'conference@example.com',
      'Free parking at Gate 2. Lunch is served at 1:00 PM in the ground floor cafeteria. Please bring your QR ticket. Dress code: smart casual.',
      'published',
    ]);
    const meetup = await insert(eventSql, [
      organizer,
      'Dhaka Startup Meetup',
      'An evening for founders, developers and investors.',
      'Banani, Dhaka',
      addDays(startDate, 30),
      addDays(startDate, 30),
      `${addDays(startDate, 28)} 23:59:00`,
      'meetup@example.com',
      null,
      'draft',
    ]);

    const roomIds = {};
    for (const [name, capacity] of [['Main Hall', 300], ['Room 101', 60], ['Lab 3', 40]]) {
      roomIds[name] = await insert('INSERT INTO rooms (event_id, name, capacity) VALUES (?, ?, ?)', [conference, name, capacity]);
    }
    await insert('INSERT INTO rooms (event_id, name, capacity) VALUES (?, ?, ?)', [meetup, 'Lounge', 80]);

    const sessionIds = [];
    for (const [title, speaker, room, start, end, seats] of SESSIONS) {
      sessionIds.push(
        await insert(
          'INSERT INTO sessions (event_id, room_id, title, speaker, start_time, end_time, seat_limit) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [conference, roomIds[room], title, speaker, at(start), at(end), seats],
        ),
      );
    }

    for (const [number, picks] of Object.entries(PICKS)) {
      const registration = await insert('INSERT INTO registrations (event_id, user_id, qr_token) VALUES (?, ?, ?)', [
        conference,
        attendees[number - 1],
        randomUUID(),
      ]);
      for (const pick of picks) {
        await insert('INSERT INTO registration_sessions (registration_id, session_id) VALUES (?, ?)', [registration, sessionIds[pick - 1]]);
      }
    }

    for (const id of [volunteer, volunteer2]) {
      await insert('INSERT INTO event_volunteers (event_id, user_id) VALUES (?, ?)', [conference, id]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}
