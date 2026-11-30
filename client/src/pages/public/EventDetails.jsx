import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ChatWidget from '../../components/chat/ChatWidget.jsx';
import Icon from '../../components/Icon.jsx';
import SeatBadge from '../../components/SeatBadge.jsx';
import { Alert, Empty, Loading, LoadError } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAutoReload } from '../../hooks/useAutoReload.js';
import { useFetch } from '../../hooks/useFetch.js';
import { daysBetween, formatDateRange, formatDateTime, formatDay, formatTime, plural } from '../../utils/format.js';

const toMs = (value) => Date.parse(`${value.replace(' ', 'T')}Z`);
const BREAK_MS = 30 * 60 * 1000;

/** Adds a break row where nothing runs for 30 minutes or more. */
function withBreaks(sessions) {
  const rows = [];
  let end = null;
  for (const session of sessions) {
    if (end && toMs(session.start_time) - toMs(end) >= BREAK_MS) rows.push({ id: `break-${end}`, isBreak: true, start_time: end, end_time: session.start_time });
    rows.push(session);
    if (!end || session.end_time > end) end = session.end_time;
  }
  return rows;
}

function ScheduleRow({ row }) {
  const time = (
    <div className="s-time">
      {formatTime(row.start_time)}
      <span>{formatTime(row.end_time)}</span>
    </div>
  );
  if (row.isBreak) {
    return (
      <div className="sess break">
        {time}
        <div className="s-main">
          <b>Break</b>
        </div>
      </div>
    );
  }
  return (
    <div className="sess">
      {time}
      <div className="s-main">
        <b>{row.title}</b>
        <div className="meta small">
          {row.speaker && (
            <span>
              <Icon name="mic" className="sm" />
              {row.speaker}
            </span>
          )}
          <span>
            <Icon name="door" className="sm" />
            {row.room_name}
          </span>
        </div>
        {row.description && <p className="small muted mt-1">{row.description}</p>}
      </div>
      <SeatBadge session={row} />
    </div>
  );
}

function Schedule({ event }) {
  const days = daysBetween(event.start_date, event.end_date);
  const used = days.filter((day) => event.sessions.some((s) => s.start_time.startsWith(day)));
  const [chosen, setChosen] = useState(null);
  const day = used.includes(chosen) ? chosen : used[0];

  return (
    <section className="card">
      <div className="card-head">
        <h2>Schedule</h2>
        <span className="xs muted">Seats update every 30 seconds</span>
      </div>
      {used.length === 0 ? (
        <Empty icon="cal" title="The schedule is not ready yet" />
      ) : (
        <div className="card-body">
          <div className="tabs" role="group" aria-label="Days">
            {used.map((d) => (
              <button key={d} type="button" className={d === day ? 'active' : ''} aria-pressed={d === day} onClick={() => setChosen(d)}>
                Day {days.indexOf(d) + 1} · {formatDay(d)}
              </button>
            ))}
          </div>
          <div className="sched">
            {withBreaks(event.sessions.filter((s) => s.start_time.startsWith(day))).map((row) => (
              <ScheduleRow key={row.id} row={row} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function RegisterCard({ event, user, registration }) {
  const canRegister = !user || user.role === 'attendee';
  return (
    <div className="card">
      <div className="card-body stack">
        {registration ? (
          <Alert type="ok" title="You're registered">
            {plural(registration.session_ids.length, 'session')} selected
          </Alert>
        ) : (
          <div>
            <h3>Registration</h3>
            <p className="small muted mt-2">
              {event.registration_open ? 'Pick the sessions you want after you click register.' : 'Registration for this event is closed.'}
            </p>
          </div>
        )}
        {event.registration_deadline && (
          <div className="kv">
            <span>
              <Icon name="clock" className="sm" /> {event.registration_open ? 'Closes' : 'Closed'}
            </span>
            <b>{formatDateTime(event.registration_deadline)}</b>
          </div>
        )}
        <div className="kv">
          <span>
            <Icon name="users" className="sm" /> Registered
          </span>
          <b>{event.registration_count === 1 ? '1 person' : `${event.registration_count} people`}</b>
        </div>

        {registration && (
          <Link className="btn btn-primary btn-lg btn-block" to={`/my/tickets/${registration.id}`}>
            <Icon name="ticket" className="sm" />
            View my ticket
          </Link>
        )}
        {!registration && canRegister && event.registration_open && (
          <Link className="btn btn-primary btn-lg btn-block" to={`/events/${event.id}/register`}>
            Register now
            <Icon name="right" className="sm" />
          </Link>
        )}
        {!registration && canRegister && !event.registration_open && (
          <button type="button" className="btn btn-primary btn-lg btn-block" disabled>
            Registration closed
          </button>
        )}
        {event.is_owner && (
          <Link className="btn btn-outline btn-block" to={`/organizer/events/${event.id}/edit`}>
            <Icon name="edit" className="sm" />
            Manage this event
          </Link>
        )}
        {!canRegister && !event.is_owner && <p className="xs muted center">Use an attendee account to register.</p>}
        {canRegister && event.registration_open && (
          <p className="xs muted center">One registration per account. You can change sessions while registration is open.</p>
        )}
      </div>
    </div>
  );
}

export default function EventDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, error, loading, reload } = useFetch(`/events/${id}`);
  const mine = useFetch(user?.role === 'attendee' ? '/me/registrations' : null);
  const [chatOpen, setChatOpen] = useState(false);
  useAutoReload(reload, 30);

  if (loading) return <Loading />;
  if (error) return <LoadError error={error} onRetry={reload} />;

  const { event } = data;
  const registration = mine.data?.registrations.find((r) => r.event_id === event.id && r.status === 'registered');
  const speakers = new Set(event.sessions.map((s) => s.speaker).filter(Boolean)).size;
  const facts = [
    ['list', event.sessions.length, 'Sessions'],
    ['door', event.rooms.length, 'Rooms'],
    ['mic', speakers, 'Speakers'],
    ['cal', daysBetween(event.start_date, event.end_date).length, 'Days'],
  ];

  return (
    <>
      <section className={`event-hero c${(event.id % 3) + 1}`}>
        <div className="page-container">
          <Link className="back-link" to="/">
            <Icon name="left" className="sm" />
            All events
          </Link>
          <span className={`badge on-dark ${event.registration_open ? 'badge-green' : 'badge-grey'}`}>
            {event.status === 'draft' ? 'Draft: only you can see this page' : event.registration_open ? 'Registration open' : 'Registration closed'}
          </span>
          <h1 className="mt-2">{event.title}</h1>
          <div className="meta on-dark mt-2">
            <span>
              <Icon name="cal" className="sm" />
              {formatDateRange(event.start_date, event.end_date)}
            </span>
            <span>
              <Icon name="pin" className="sm" />
              {event.venue}
            </span>
            <span>
              <Icon name="mail" className="sm" />
              <a className="text-white" href={`mailto:${event.contact_email}`}>
                {event.contact_email}
              </a>
            </span>
          </div>
        </div>
      </section>

      <main className="page">
        <div className="page-container layout-side">
          <div className="stack">
            <section className="card">
              <div className="card-body">
                <h2>About</h2>
                <p className="mt-2 text-2 whitespace-pre-line">{event.description || 'The organizer has not added a description yet.'}</p>
                <div className="facts mt-4">
                  {facts.map(([icon, value, label]) => (
                    <div key={label}>
                      <Icon name={icon} />
                      <b>{value}</b>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
            <Schedule event={event} />
          </div>

          <aside className="stack sticky-side">
            <RegisterCard event={event} user={user} registration={registration} />
            <div className="card">
              <div className="card-body stack-sm">
                <h3>Venue</h3>
                <div className="map-mock" aria-hidden="true">
                  <Icon name="pin" />
                </div>
                <p className="small">
                  <b className="bold">{event.venue}</b>
                  <br />
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.venue)}`} target="_blank" rel="noreferrer">
                    Open in Google Maps
                  </a>
                </p>
              </div>
            </div>
            <button type="button" className="card ask-card" onClick={() => setChatOpen(true)}>
              <span className="ask-ico">
                <Icon name="bot" />
              </span>
              <span>
                <b>Have a question?</b>
                <span className="xs muted">Ask the event assistant in English or বাংলা</span>
              </span>
              <Icon name="chevr" className="sm" />
            </button>
          </aside>
        </div>
      </main>
      <ChatWidget key={event.id} event={event} open={chatOpen} onOpenChange={setChatOpen} />
    </>
  );
}
