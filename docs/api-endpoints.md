# API Endpoints

- Base URL: `/api`
- Authentication: send the JWT in the `Authorization: Bearer <token>` header.
- Every error response uses the same shape:

```json
{ "error": { "code": "SESSION_FULL", "message": "This session is full." } }
```

## Auth (Member A)

| Method | Path | Role | Description |
|---|---|---|---|
| POST | `/auth/register` | Public | Create an account `{ name, email, phone, password, role }` |
| POST | `/auth/login` | Public | Returns `{ token, user }` |
| GET | `/auth/me` | Any | Current user |

## Events and Rooms (Member A)

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/events` | Public | Published events (`?q=` search) |
| GET | `/events/:id` | Public | Event with rooms and sessions, including `taken` and `seats_left`. Drafts and `extra_info` are only for the owner |
| GET | `/organizer/events` | Organizer | My events, with registration and check-in counts |
| GET | `/organizer/events/:id/stats` | Organizer (owner) | Seats and arrivals per session, and recent activity |
| POST | `/events` | Organizer | Create an event (draft). `rooms: [{ name, capacity }]` is optional |
| PUT | `/events/:id` | Organizer (owner) | Update an event |
| PATCH | `/events/:id/status` | Organizer (owner) | `{ status: 'published' \| 'closed' \| 'draft' }` |
| DELETE | `/events/:id` | Organizer (owner) | Delete an event (only if it has no registrations) |
| POST | `/events/:id/rooms` | Organizer (owner) | Add a room |
| PUT | `/rooms/:id` | Organizer (owner) | Edit a room |
| DELETE | `/rooms/:id` | Organizer (owner) | Delete a room (only if it has no sessions) |

## Sessions (Member A)

| Method | Path | Role | Description |
|---|---|---|---|
| POST | `/events/:id/sessions` | Organizer (owner) | Add a session. Checks `INVALID_TIME` and `ROOM_CLASH` |
| PUT | `/sessions/:id` | Organizer (owner) | Edit a session. Also checks `SEAT_LIMIT_TOO_LOW`. **Emails affected attendees** and returns `notified` and `clashing` |
| DELETE | `/sessions/:id` | Organizer (owner) | Delete a session. **Emails affected attendees** |

## Registrations and Tickets (Member B)

| Method | Path | Role | Description |
|---|---|---|---|
| POST | `/events/:id/register` | Attendee | `{ sessionIds: [] }`, at least one. Checks `REGISTRATION_CLOSED`, `ALREADY_REGISTERED`, `TIME_CLASH`, `SESSION_STARTED` and `SESSION_FULL`. Returns the ticket and `emailed`. **Sends a confirmation email** |
| GET | `/me/registrations` | Attendee | My registrations, with the chosen `session_ids` |
| GET | `/registrations/:id` | Attendee (owner) | Ticket details with the sessions and `qr_token` (empty when cancelled) |
| PUT | `/registrations/:id/sessions` | Attendee (owner) | Change the selected sessions (same checks as register) |
| DELETE | `/registrations/:id` | Attendee (owner) | Cancel a registration (sets status to `cancelled`). Not after check-in or after the event. Registering again gives a new `qr_token` |

## Chatbot (Member B)

| Method | Path | Role | Description |
|---|---|---|---|
| POST | `/events/:id/chat` | Public | `{ message }` (500 characters at most) returns `{ reply, answered }`. `answered` is false when the event information has no answer. 5s timeout, 10 questions per minute, `CHAT_UNAVAILABLE` on failure |

## Volunteers (Member C)

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/events/:id/volunteers` | Organizer (owner) | Assigned volunteers, with their check-ins and last activity |
| POST | `/events/:id/volunteers` | Organizer (owner) | `{ email }`. The account must have the volunteer role. Errors: `VOLUNTEER_NOT_FOUND`, `ALREADY_ASSIGNED` |
| DELETE | `/events/:id/volunteers/:userId` | Organizer (owner) | Remove a volunteer. Access stops right away, past check-ins stay |
| GET | `/volunteer/events` | Volunteer | My assigned events (no drafts), with counters |

## Check-in (Member C)

| Method | Path | Role | Description |
|---|---|---|---|
| POST | `/events/:id/checkin` | Volunteer (assigned) | `{ qrToken }` returns `{ ticket, stats }`. Errors: `INVALID_TICKET`, `WRONG_EVENT` (`details.event`), `ALREADY_CHECKED_IN` (`details.ticket` shows the first check-in), `NOT_ASSIGNED` |
| GET | `/events/:id/checkin/search?q=` | Volunteer (assigned) | Search attendees by name, email, phone or ticket code (2 letters or more, 50 results). Phone numbers are partly hidden |
| POST | `/registrations/:id/checkin` | Volunteer (assigned) | Manual check-in, same rules and errors |
| GET | `/events/:id/checkin/stats` | Volunteer / Organizer | `{ registered, checkedIn }` |

## Reports and Export (Member C)

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/events/:id/attendees` | Organizer (owner) | Attendee list, 20 per page (`?sessionId=`, `?checkedIn=yes\|no`, `?q=`, `?page=`), with a summary |
| GET | `/events/:id/export/attendees.csv` | Organizer (owner) | CSV download (UTF-8 with BOM) |
| GET | `/events/:id/export/schedule.csv` | Organizer (owner) | CSV download |

## Error Codes

| Code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Bad or missing fields |
| `BAD_REQUEST` | 400 / 413 / 415 | The request cannot be read, or it is too large |
| `INVALID_TIME` | 400 | The session ends before it starts, or falls outside the event dates |
| `UNAUTHORIZED` | 401 | No token, or an invalid token |
| `INVALID_LOGIN` | 401 | Wrong email or password |
| `FORBIDDEN` | 403 | Wrong role, or not the owner |
| `VOLUNTEER_NOT_FOUND` | 404 | No volunteer account uses this email |
| `ALREADY_ASSIGNED` | 409 | This volunteer is already in the list |
| `NOT_ASSIGNED` | 403 | The volunteer is not assigned to this event |
| `NOT_FOUND` | 404 | The resource does not exist |
| `EMAIL_TAKEN`, `PHONE_TAKEN` | 409 | The email or phone is already used |
| `ALREADY_REGISTERED` | 409 | The user is already registered for this event |
| `REGISTRATION_CLOSED` | 409 | The deadline has passed, the event is closed or it is over |
| `REGISTRATION_CANCELLED` | 409 | The registration was cancelled |
| `SESSION_FULL` | 409 | No seats left. `details.sessionIds` lists the full sessions |
| `SESSION_STARTED` | 409 | The session has already started |
| `TIME_CLASH` | 409 | Two of the chosen sessions overlap |
| `NOT_READY` | 409 | A published event needs at least one room and one session |
| `HAS_REGISTRATIONS` | 409 | Not possible because people have registered |
| `ROOM_IN_USE` | 409 | The room has sessions |
| `ROOM_CLASH` | 409 | The room is already used at that time |
| `SEAT_LIMIT_TOO_LOW` | 409 | The new limit is below the current registrations |
| `ALREADY_CHECKED_IN` | 409 | The ticket has already been used |
| `INVALID_TICKET`, `WRONG_EVENT` | 404 / 409 | The QR code is unknown, or belongs to another event |
| `TOO_MANY_REQUESTS` | 429 | Too many attempts in a short time |
| `CHAT_UNAVAILABLE` | 503 | The chatbot failed or timed out |

## Environment Variables

See `server/.env.example` and `client/.env.example`.
