# Ayojon

Ayojon ("arrangement") is a web platform for planning conferences and handling registration. Organizers set up an event and its sessions, attendees register and pick sessions, and volunteers check people in at the door by scanning a QR code. A help chatbot answers common questions about the event in English or Bangla.

## Features

- Accounts for three roles: Organizer, Attendee and Volunteer. Each role only sees its own pages.
- Event setup with dates, venue, rooms and seat limits
- Session management: add, edit and delete sessions
- Online registration and session selection
  - A session cannot go over its seat limit
  - An attendee cannot pick two sessions that run at the same time
  - The same account (email or phone) cannot register twice for one event
- A QR ticket for every registration, and QR check-in for volunteers
- Email updates to attendees when a session changes
- Attendee list and schedule export (CSV)
- An event help chatbot (English and Bangla) that answers from the saved event information

**Status:** all pages and the API are built and tested. Next: deployment, user manual and final report.

## Tech Stack

| Layer | Tools |
|---|---|
| Frontend | React (Vite), Tailwind CSS, React Router, Axios, qrcode.react, html5-qrcode, jsQR |
| Backend | Node.js, Express.js, mysql2, bcryptjs, jsonwebtoken, zod, Nodemailer |
| Database | MySQL 8 |
| Chatbot | Google Gemini API (free tier) |

## Getting Started

You need [Node.js](https://nodejs.org) 22 or newer, [Git](https://git-scm.com) and [MySQL 8](https://dev.mysql.com/downloads/installer/).

**1. Get the code**

```bash
git clone https://github.com/safaat260/ayojon.git
cd ayojon
```

**2. Backend**

```bash
cd server
npm install
```

Copy `.env.example` to `.env`, then set `DB_PASSWORD` (your MySQL password) and `JWT_SECRET` (any long random text).

```bash
npm run db:setup     # creates the database, tables and demo data
npm run dev          # http://localhost:5000
```

**3. Frontend** (in a second terminal)

```bash
cd client
npm install
npm run dev          # http://localhost:5173
```

The chatbot needs a free Gemini key (`GEMINI_API_KEY` and `GEMINI_MODEL` in `server/.env`). Without it the site works and the chatbot says that it is not available.

Copy `client/.env.example` to `client/.env` only if your API runs on another address.

**Demo accounts** (local demo data, password `Demo12345`)

| Role | Email |
|---|---|
| Organizer | `organizer@example.com` |
| Attendee | `attendee@example.com` |
| Volunteer | `volunteer@example.com` |

## Commands

| Where | Command | What it does |
|---|---|---|
| `server` | `npm run dev` | Start the API and restart on changes |
| `server` | `npm test` | Run the tests in separate `ayojon_test_...` databases (the MySQL user must be allowed to create them) |
| `server` | `npm run db:setup` | Create the database if it is missing |
| `server` | `npm run db:reset` | Delete all local data and start again with demo data |
| `client` | `npm run dev` | Start the website |
| `client` | `npm run build` | Build the website for deployment |

## Project Structure

```
ayojon/
├── client/src/
│   ├── api/            requests to the backend
│   ├── components/     shared parts (navbar, icons, layout)
│   ├── context/        login state
│   ├── pages/          auth, public, attendee, organizer, volunteer
│   └── styles/         design system
├── server/
│   ├── db/             schema.sql, demo data, setup script
│   ├── src/modules/    auth, events, sessions, registrations, chat, volunteers, checkin, reports
│   └── test/
└── docs/
```

## Documents

- [Project plan and timeline](docs/project-plan.md)
- [Pages and routes](docs/pages-and-routes.md)
- [Database schema](docs/database-schema.md)
- [API endpoints](docs/api-endpoints.md)
- [Postman collection](docs/postman/ayojon.postman_collection.json): import it in Postman and run it on fresh demo data
- [Git workflow](docs/git-workflow.md)
- [Backlog](docs/backlog.md)
