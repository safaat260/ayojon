# Database Schema (MySQL)

The same SQL is in `server/db/schema.sql`. Run it with `npm run db:setup`, which also creates the database. Member A owns the file, and any change is discussed with the whole team first.

## Tables

| Table | Purpose |
|---|---|
| `users` | All accounts, with role `organizer`, `attendee` or `volunteer` |
| `events` | Conferences created by organizers |
| `rooms` | Rooms of an event, each with a capacity |
| `sessions` | Talks or workshops inside an event |
| `registrations` | One row per attendee per event. Holds the QR token and check-in info |
| `registration_sessions` | The sessions an attendee picked |
| `event_volunteers` | Which volunteers can check people in for which event |

## Relationships

```
users 1 ── * events             (organizer_id)
events 1 ── * rooms
events 1 ── * sessions
rooms 1 ── * sessions
events 1 ── * registrations ── * 1 users (attendee)
registrations * ── * sessions   (through registration_sessions)
events * ── * users (volunteer) (through event_volunteers)
```

## SQL

```sql
CREATE TABLE users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  phone         VARCHAR(20)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('organizer','attendee','volunteer') NOT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE events (
  id                    INT AUTO_INCREMENT PRIMARY KEY,
  organizer_id          INT NOT NULL,
  title                 VARCHAR(200) NOT NULL,
  description           TEXT,
  venue                 VARCHAR(255) NOT NULL,
  start_date            DATE NOT NULL,
  end_date              DATE NOT NULL,
  registration_deadline DATETIME NULL,
  contact_email         VARCHAR(150) NOT NULL,
  extra_info            TEXT,              -- extra facts for the chatbot
  status                ENUM('draft','published','closed') NOT NULL DEFAULT 'draft',
  created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_event_dates CHECK (end_date >= start_date),
  FOREIGN KEY (organizer_id) REFERENCES users(id)
);

CREATE TABLE rooms (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  event_id  INT NOT NULL,
  name      VARCHAR(100) NOT NULL,
  capacity  INT NOT NULL,
  CONSTRAINT chk_room_capacity CHECK (capacity > 0),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);

CREATE TABLE sessions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  event_id    INT NOT NULL,
  room_id     INT NOT NULL,
  title       VARCHAR(200) NOT NULL,
  speaker     VARCHAR(150),
  description TEXT,
  start_time  DATETIME NOT NULL,
  end_time    DATETIME NOT NULL,
  seat_limit  INT NOT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT chk_session_time CHECK (end_time > start_time),
  CONSTRAINT chk_seat_limit   CHECK (seat_limit > 0),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (room_id)  REFERENCES rooms(id),
  INDEX idx_sessions_event_time (event_id, start_time)
);

CREATE TABLE registrations (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  event_id       INT NOT NULL,
  user_id        INT NOT NULL,
  qr_token       CHAR(36) NOT NULL UNIQUE,   -- random UUID, never the numeric id
  status         ENUM('registered','cancelled') NOT NULL DEFAULT 'registered',
  checked_in_at  DATETIME NULL,
  checked_in_by  INT NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_event_user (event_id, user_id),
  FOREIGN KEY (event_id)      REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)       REFERENCES users(id),
  FOREIGN KEY (checked_in_by) REFERENCES users(id)
);

CREATE TABLE registration_sessions (
  registration_id INT NOT NULL,
  session_id      INT NOT NULL,
  PRIMARY KEY (registration_id, session_id),
  FOREIGN KEY (registration_id) REFERENCES registrations(id) ON DELETE CASCADE,
  FOREIGN KEY (session_id)      REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE TABLE event_volunteers (
  event_id   INT NOT NULL,
  user_id    INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (event_id, user_id),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)  REFERENCES users(id)
);
```

## Notes

- **Duplicate registration:** each account has a unique email and phone, and `uq_event_user` allows only one registration per account per event. Together these cover the "same email or phone cannot register twice" rule.
- **Re-registering after a cancel:** update the existing row back to `registered`, with a new `qr_token` and new sessions. Do not insert a new row, because the unique key would block it.
- **Seat count:** count the `registration_sessions` rows joined with `registrations.status = 'registered'`. Do not store a counter column.
- **Seat-limit transaction (Member B):**
  ```
  BEGIN;
  SELECT id, seat_limit, start_time, end_time FROM sessions WHERE id IN (...) FOR UPDATE;
  -- count current seats per session, reject if count >= seat_limit  -> SESSION_FULL
  -- reject if any two chosen sessions overlap                       -> TIME_CLASH
  INSERT registration + registration_sessions;
  COMMIT;
  ```
- **Overlap check:** two sessions overlap when `a.start_time < b.end_time AND b.start_time < a.end_time`.
- **Deleting an event:** MySQL refuses to delete an event that still has sessions, because `sessions.room_id` protects the rooms. In one transaction, delete the sessions first and then the event.
- **Room of a session:** the database does not check that `room_id` belongs to the same event, so the API must check it.
- **Volunteer accounts:** `event_volunteers` and `registrations` accept any user, so the API must check the role.
- **Bangla text:** use `utf8mb4` everywhere so Bangla names and text save correctly.
