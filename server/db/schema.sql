-- Ayojon database schema (MySQL 8). Run with: npm run db:setup
-- Same 7 tables as docs/database-schema.md. Agree any change with the whole team first.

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
