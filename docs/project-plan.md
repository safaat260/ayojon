# Project Plan

## 1. Goal

Build Ayojon, a website where:

- organizers set up a conference with rooms, sessions and seat limits
- attendees register and pick sessions
- volunteers check attendees in with QR codes

A chatbot answers common event questions in English and Bangla.

## 2. Modules and Ownership

The work is split by feature. Each member builds both the frontend and the backend of their own modules. Everyone works full stack, and each person mostly touches their own folders, which keeps merge conflicts low.

| Member | Area | Modules |
|---|---|---|
| **A** | Accounts and Event Setup (Organizer) | Project setup, database schema, authentication and roles, events, rooms, sessions, email notifications, security pass |
| **B** | Attendee Experience and Chatbot | Public event pages, registration with seat-limit and clash rules, QR tickets, chatbot (backend and widget) |
| **C** | Check-in, Volunteers and Reports | Volunteer assignment, volunteer dashboard, QR scanning and check-in, manual check-in, attendee list, CSV export, seed data, deployment |

### Pages per member (5 each)

| Member A | Member B | Member C |
|---|---|---|
| Login | Home / Event list | Volunteer Dashboard |
| Sign Up | Event Details & Schedule | QR Scanner & Check-in Result |
| Organizer Dashboard | Registration & Session Picker | Manual Check-in / Attendee Search |
| Create / Edit Event | My Tickets (QR) | Attendee List & Export (Organizer) |
| Session Manager | Chatbot Widget | Volunteer Management (Organizer) |

The full details for every page are in [pages-and-routes.md](pages-and-routes.md).

### Code ownership (folders)

| Folder | Owner |
|---|---|
| `server/src/modules/auth`, `events`, `sessions`, `notifications` | A |
| `server/src/modules/registrations`, `chat` | B |
| `server/src/modules/volunteers`, `checkin`, `reports` | C |
| `client/src/pages/auth`, `client/src/pages/organizer` (dashboard, event form, sessions) | A |
| `client/src/pages/public`, `client/src/pages/attendee`, `client/src/components/chat` | B |
| `client/src/pages/volunteer`, `client/src/pages/organizer` (attendees, volunteers) | C |
| `server/db/schema.sql` | A (changes are agreed with the whole team) |
| `server/db/seed.js` | C |

## 3. Timeline (2026)

The plan was updated on 30 November, when the starter project was ready. The final submission date has not changed.

| Phase | Dates | Goal | Demo at the end |
|---|---|---|---|
| Design | done | Screens, database and data flow designs | Designs submitted |
| Setup | 30 Nov | Repository, starter project, database, sign up and log in | Log in as each role |
| Core | 1 – 6 Dec | Events, sessions, registration, seat limits, volunteers, attendee list | Organizer creates an event, attendee registers |
| Check-in, email, chatbot | 7 – 10 Dec | QR tickets, scanning, emails, export, chatbot | Full flow from event to check-in |
| Test and deploy | 11 – 13 Dec | Testing, bug fixing, mobile pass, deployment | Live site |
| Final | 14 – 18 Dec | User manual, final report, presentation | Submission |

### Dependencies to watch

1. **Auth (A)** is done: sign up, log in, `requireAuth` and `requireRole` are ready to use.
2. **Events and sessions API (A)** blocks registration (B) and the attendee list (C), so A builds it first. Until then B and C use the demo data from `npm run db:setup`.
3. **The registration table (B)** blocks check-in (C). The schema is agreed, so C can build check-in against the demo data.
4. **The mailer (A)** is used by B for the optional registration-confirmation email.

## 4. Key Business Rules

These rules must be enforced on the **server**, not only in the UI.

| Rule | Where | Error code |
|---|---|---|
| A session cannot go over its seat limit | Registration (transaction + lock on the event row) | `SESSION_FULL` |
| An attendee cannot pick two overlapping sessions | Registration | `TIME_CLASH` |
| One registration per account per event | `UNIQUE(event_id, user_id)` | `ALREADY_REGISTERED` |
| Email and phone are unique per account | `users` table unique keys | `EMAIL_TAKEN`, `PHONE_TAKEN` |
| A session must end after it starts and stay inside the event dates | Session create/edit | `INVALID_TIME` |
| Two sessions cannot use the same room at the same time | Session create/edit | `ROOM_CLASH` |
| A seat limit cannot be set lower than the current number of registrations | Session edit | `SEAT_LIMIT_TOO_LOW` |
| Only volunteers assigned to an event can check people in for it | Check-in | `NOT_ASSIGNED` |
| A ticket can be checked in only once. A second scan shows the time of the first check-in | Check-in | `ALREADY_CHECKED_IN` |
| The site keeps working if the chatbot is down | Chat endpoint returns a fallback message | `CHAT_UNAVAILABLE` |

## 5. Chatbot Design

- Endpoint: `POST /api/events/:id/chat` with `{ message }`.
- The server builds a context from the event (title, dates, venue, contact, `extra_info`) and its sessions (title, speaker, room, time, seats left).
- Instructions to the model:
  - answer only from the given context
  - reply in the same language as the question (Bangla or English)
  - keep answers short
  - if the answer is not in the context, tell the user to contact the organizer at `<contact_email>`
- The Gemini API key is kept only on the server, in `.env`. It is never sent to the client.
- Requests time out after 5 seconds and return a fallback message. The rest of the site never depends on the chatbot.
- Rate limit: about 10 messages per minute per user/IP.
- The chatbot cannot register anyone or change any data. It only reads.
- Check the current free-tier model name in Google AI Studio and set it in `GEMINI_MODEL`.

## 6. Email Notifications

- Nodemailer with SMTP. A Gmail app password is fine for development.
- When a session is edited (time, room or title) or deleted, every attendee who selected it gets an email.
- Emails are sent after the database change is saved. If sending fails, the error is logged, and the edit still succeeds.

## 7. Definition of Done

A task is done when:

- it works through the UI and has been tested with Postman, including the error cases
- it works at phone width (375px) and on desktop
- it has loading, empty and error states
- it has no console errors and no secrets in the code
- it is merged into `main` through a pull request that a teammate has reviewed

## 8. Testing Plan

- The Postman collection is in `docs/postman`. Each member keeps the folder of their own endpoints up to date.
- Must-test scenarios before the final week:
  1. Two attendees try to take the last seat at the same time, and only one succeeds.
  2. An attendee picks two overlapping sessions and is blocked.
  3. Registering twice for the same event is blocked.
  4. Scanning the same QR code twice shows "already checked in".
  5. A volunteer not assigned to the event cannot check anyone in.
  6. Editing a session time sends emails to the affected attendees.
  7. The chatbot answers a Bangla question and an English question correctly.
  8. With a wrong or missing chatbot key, a fallback message shows and the rest of the site works.
  9. An attendee opening an organizer URL is redirected.
  10. The CSV export opens correctly in Excel, including Bangla names (UTF-8 with BOM).

## 9. Deployment Plan (Member C)

| Part | Option (free tier) |
|---|---|
| Frontend | Vercel or Netlify |
| Backend | Render |
| MySQL | Aiven (free MySQL plan) or a similar free host |

Set the environment variables on each host and allow only the frontend URL in CORS.

## 10. Out of Scope

- online payment
- mobile apps
- live streaming
- paper review
- badge printing

Future work: payments, a mobile app, offline check-in.
