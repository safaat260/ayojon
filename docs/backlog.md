# Backlog

Each row becomes one GitHub issue. Owner: **A** = Accounts and Event Setup, **B** = Attendee and Chatbot, **C** = Check-in, Volunteers and Reports.

## Setup (30 Nov) – done

| # | Task | Owner | Labels |
|---|---|---|---|
| 1 | Scaffold `client` (Vite + React + Tailwind + React Router) and `server` (Express) with the folder structure | A | setup |
| 2 | Write `server/db/schema.sql` and a mysql2 connection pool | A | database |
| 3 | Auth API: register, login, me (bcryptjs + JWT) | A | backend, auth |
| 4 | `requireAuth` and `requireRole` middleware, plus a central error handler that uses the error format | A | backend, auth |
| 5 | AuthContext, ProtectedRoute and role-based redirect. Shared navbar and layout | A | frontend, auth |
| 6 | Axios client with token header and error toast (`client/src/api/http.js`) | C | frontend |
| 7 | `server/db/seed.js`: 1 organizer, 2 volunteers, 10 attendees, 2 events, rooms, sessions, some registrations | C | database |
| 8 | Agree on Tailwind theme colours and fonts from the prototype | All | frontend |
| 9 | Home page UI with mock data | B | frontend |
| 10 | Volunteer dashboard UI with mock data | C | frontend |

## Core Features (1 – 6 Dec) – done

| # | Task | Owner | Labels |
|---|---|---|---|
| 11 | Login page and Sign Up page (connected to the API) | A | frontend, auth |
| 12 | Events API: CRUD, status change, organizer's events with counts | A | backend, events |
| 13 | Rooms API | A | backend, events |
| 14 | Create / Edit Event page (with rooms and the chatbot extra info) | A | frontend, events |
| 15 | Sessions API with `INVALID_TIME`, `ROOM_CLASH` and `SEAT_LIMIT_TOO_LOW` checks | A | backend, sessions |
| 16 | Session Manager page | A | frontend, sessions |
| 17 | Organizer Dashboard page | A | frontend, events |
| 18 | Home page connected to `GET /events` with search | B | frontend |
| 19 | Event Details & Schedule page (seats left per session) | B | frontend |
| 20 | Registration API: transaction, seat limit, time clash, duplicate check | B | backend, registration, priority: high |
| 21 | Registration & Session Picker page (disable full or clashing sessions) | B | frontend, registration |
| 22 | Change sessions and cancel registration (API and UI) | B | registration |
| 23 | Volunteer assignment API, plus the volunteer's own events | C | backend, volunteers |
| 24 | Volunteer Management page (organizer) | C | frontend, volunteers |
| 25 | Volunteer Dashboard connected to the API | C | frontend, volunteers |
| 26 | Attendee list API with filters | C | backend, reports |
| 27 | Attendee List page | C | frontend, reports |

## Check-in, Email and Chatbot (7 – 10 Dec) – done

| # | Task | Owner | Labels |
|---|---|---|---|
| 28 | Nodemailer setup and an HTML email template | A | backend, email |
| 29 | Email affected attendees when a session is edited or deleted | A | backend, email |
| 30 | Registration confirmation email (uses the mailer from #28) | B | backend, email |
| 31 | Organizer Dashboard stats (registrations and check-ins per session) | A | events |
| 32 | QR token on registration, plus a My Tickets page with qrcode.react and PNG download | B | ticket |
| 33 | Chat API: context builder, Gemini call, language matching, 5s timeout, fallback, rate limit | B | backend, chat |
| 34 | Chatbot widget UI | B | frontend, chat |
| 35 | Check-in API (QR token) with all error cases | C | backend, checkin, priority: high |
| 36 | QR Scanner page (html5-qrcode) with green, yellow and red result cards | C | frontend, checkin |
| 37 | Manual check-in: search API and page | C | checkin |
| 38 | CSV export of attendees and schedule (UTF-8 with BOM) | C | backend, reports |

## Testing and Deploy (11 – 13 Dec) – tasks 41, 42 and 43 are done

| # | Task | Owner | Labels |
|---|---|---|---|
| 39 | Postman collection (ready in `docs/postman`): every member runs and checks the own folder | All | test |
| 40 | Mobile and responsive pass on own pages | All | frontend |
| 41 | Security pass: input validation, helmet, CORS, rate limit on login | A | backend |
| 42 | Chatbot test list: 10 English and 10 Bangla questions, plus a test with the key missing | B | chat, test |
| 43 | Concurrency test: two users take the last seat at the same time | B | registration, test |
| 44 | Deploy the database, backend and frontend. Set environment variables and CORS | C | deploy |
| 45 | Bug fixing from the full-flow test | All | bug |

## Final (14 – 18 Dec)

| # | Task | Owner | Labels |
|---|---|---|---|
| 46 | User manual: Organizer section | A | docs |
| 47 | User manual: Attendee and Chatbot section | B | docs |
| 48 | User manual: Volunteer section, plus the deployment guide | C | docs |
| 49 | Final report and presentation slides | All | docs |

## Stretch (only if time is left)

- Profile page (edit name and phone, change password)
- Per-session check-in at room doors
- Announcement email from the organizer to all attendees
