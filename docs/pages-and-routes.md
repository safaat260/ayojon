# Pages and Routes

There are 15 pages, 5 per member. Every page needs **loading**, **empty** and **error** states, and must work at phone width.

Shared layout (Member A): a top navbar with the logo and links for the user's role, plus a logout button. On mobile the links fold into a hamburger menu.

## Member A: Accounts and Event Setup

| # | Page | Route | Role |
|---|---|---|---|
| A1 | Login | `/login` | Public |
| A2 | Sign Up | `/signup` | Public |
| A3 | Organizer Dashboard | `/organizer` | Organizer |
| A4 | Create / Edit Event | `/organizer/events/new`, `/organizer/events/:id/edit` | Organizer |
| A5 | Session Manager | `/organizer/events/:id/sessions` | Organizer |

**A1 Login**
- Fields: email and password, with a show/hide password toggle.
- Shows an error for wrong credentials. Links to Sign Up.
- After login, each role goes to its own home: Organizer → `/organizer`, Attendee → `/my/tickets` (or back to the page they came from), Volunteer → `/volunteer`.

**A2 Sign Up**
- Fields: name, email, phone, password, confirm password.
- Role selector: Attendee, Organizer or Volunteer.
- Validates input as the user types. Shows "Email already used" and "Phone already used" errors.

**A3 Organizer Dashboard**
- Shows "My events" as cards. Each card has the event status (Draft / Published / Closed), its dates, and counts for registrations and check-ins.
- Has a "Create event" button.
- Quick links on each card: Edit, Sessions, Attendees, Volunteers.

**A4 Create / Edit Event**
- Event fields: title, description, venue, start and end date, registration deadline, contact email.
- "Extra info for the chatbot" text area, for things like parking, food and dress code.
- Rooms list: name and capacity, with add and remove.
- Buttons: Save draft and Publish.

**A5 Session Manager**
- Shows sessions grouped by day, in a table or timeline.
- Each session shows its title, speaker, room, start and end time, seat limit, and how many have registered.
- Add and edit happen in a modal. Delete asks for confirmation and warns that "Attendees will be emailed".
- Shows inline errors: `ROOM_CLASH`, `INVALID_TIME`, `SEAT_LIMIT_TOO_LOW`.

## Member B: Attendee Experience and Chatbot

| # | Page | Route | Role |
|---|---|---|---|
| B1 | Home / Event List | `/` | Public |
| B2 | Event Details & Schedule | `/events/:id` | Public |
| B3 | Registration & Session Picker | `/events/:id/register` | Attendee |
| B4 | My Tickets (QR) | `/my/tickets`, `/my/tickets/:registrationId` | Attendee |
| B5 | Chatbot Widget | floating button on `/events/:id` and `/my/tickets` | Public / Attendee |

**B1 Home / Event List**
- A hero section with a short pitch.
- A search box, and published events shown as cards with title, dates, venue and a "View" button.

**B2 Event Details & Schedule**
- Event info: title, dates, venue, description and contact.
- The schedule appears as tabs by day. Each session shows its time, room, speaker and "X seats left".
- A "Register" button. If the user is already registered, it changes to "View my ticket".

**B3 Registration & Session Picker**
- Lists sessions by day, each with a checkbox.
- Full sessions are disabled and marked "Full". Sessions that clash with one already picked are disabled with "Clashes with ...".
- A summary panel shows the picked sessions, followed by a Confirm button.
- On success, the user goes to their ticket.
- If a seat was taken while they were choosing, the page shows a clear error and refreshes the seat counts.

**B4 My Tickets (QR)**
- A list of the user's registrations.
- The ticket view shows a large QR code, the event name, the attendee name, the selected sessions and the check-in status.
- Buttons: "Download QR (PNG)", "Change sessions" and "Cancel registration".

**B5 Chatbot Widget**
- A chat bubble at the bottom right opens a panel.
- The panel has a welcome message and 3 suggested questions, such as "Where is the venue?", "রেজিস্ট্রেশন কীভাবে করব?" and "When does the first session start?".
- Shows a typing indicator while waiting. If the bot fails, the panel shows "Bot is not available, contact the organizer".

## Member C: Check-in, Volunteers and Reports

| # | Page | Route | Role |
|---|---|---|---|
| C1 | Volunteer Dashboard | `/volunteer` | Volunteer |
| C2 | QR Scanner & Check-in Result | `/volunteer/events/:id/scan` | Volunteer |
| C3 | Manual Check-in / Attendee Search | `/volunteer/events/:id/checkin-list` | Volunteer |
| C4 | Attendee List & Export | `/organizer/events/:id/attendees` | Organizer |
| C5 | Volunteer Management | `/organizer/events/:id/volunteers` | Organizer |

**C1 Volunteer Dashboard**
- A card for each assigned event, with its date, a checked-in / registered counter, and buttons for "Start scanning" and "Manual list".

**C2 QR Scanner & Check-in Result**
- A camera view from html5-qrcode.
- The result card shows one of three states:
  - **green**: checked in, with the name and sessions
  - **yellow**: already checked in at a given time
  - **red**: invalid ticket or wrong event
- A "Scan next" button. A live counter shows checked-in out of total.

**C3 Manual Check-in / Attendee Search**
- A fallback for when the camera or QR code doesn't work.
- A search box for name, email or phone. Results show a "Check in" button or a "Checked in" badge.

**C4 Attendee List & Export (Organizer)**
- A table of name, email, phone, sessions, registered at, and checked in (yes/no).
- Filters by session and by check-in status, plus search.
- Buttons: "Export attendees (CSV)" and "Export schedule (CSV)".
- Summary cards: total, checked in, and seats used per session.

**C5 Volunteer Management (Organizer)**
- An input to add a volunteer by email. The account must already exist with the Volunteer role.
- A list of assigned volunteers, with a remove button for each.

## User Flows (for the prototype)

1. **Organizer:** Sign Up → Dashboard → Create Event → Session Manager → Publish → Volunteer Management → Attendee List & Export
2. **Attendee:** Home → Event Details → (Chatbot) → Login/Sign Up → Registration & Session Picker → My Ticket
3. **Volunteer:** Login → Volunteer Dashboard → QR Scanner → (Manual Check-in if needed)
