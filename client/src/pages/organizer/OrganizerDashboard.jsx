import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import { Empty, Loading, LoadError, SeatBar, StatusBadge } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { dayNumber, formatDate, formatDateRange, formatDay, formatLongDay, formatTime, monthName, percent, plural, today } from '../../utils/format.js';

const FILTERS = ['all', 'published', 'draft', 'closed'];
const isLive = (event) => event.status === 'published' && event.start_date <= today() && event.end_date >= today();

/** The event that matters most now: live today, otherwise the next published one. */
function pickFocus(events) {
  const open = events.filter((e) => e.status === 'published' && e.end_date >= today());
  return open.find(isLive) || open.sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
}

function EventCard({ event }) {
  const base = `/organizer/events/${event.id}`;
  const theme = event.status === 'closed' ? 'c4' : `c${(event.id % 3) + 1}`;
  return (
    <article className="card event-card">
      <div className={`ev-cover ${theme}`}>
        <div className="date-block">
          <b>{dayNumber(event.start_date)}</b>
          <span>{monthName(event.start_date)}</span>
        </div>
        {isLive(event) && <span className="badge badge-green live">Live today</span>}
      </div>
      <div className="card-body">
        <div className="row-between">
          <StatusBadge status={event.status} />
          <span className="xs muted">
            {plural(event.session_count, 'session')} · {plural(event.room_count, 'room')}
          </span>
        </div>
        <h3 className="mt-2">{event.title}</h3>
        <div className="meta small mt-2">
          <span>
            <Icon name="cal" className="sm" />
            {formatDateRange(event.start_date, event.end_date)}
          </span>
          <span>
            <Icon name="pin" className="sm" />
            {event.venue}
          </span>
        </div>
        {event.status === 'draft' ? (
          <div className="draft-note">
            <Icon name="info" className="sm" />
            Not visible to attendees yet. Publish when sessions are ready.
          </div>
        ) : (
          <div className="mini-stats">
            <div>
              <b>{event.registration_count}</b>
              <span>Registered</span>
            </div>
            <div>
              <b>{event.checked_in_count}</b>
              <span>Checked in</span>
            </div>
            <div>
              <b>{event.volunteer_count}</b>
              <span>Volunteers</span>
            </div>
          </div>
        )}
      </div>
      <div className="card-foot quick">
        <Link to={`${base}/edit`}>
          <Icon name="edit" className="sm" />
          Edit
        </Link>
        <Link to={`${base}/sessions`}>
          <Icon name="list" className="sm" />
          Sessions
        </Link>
        <Link to={`${base}/attendees`}>
          <Icon name="users" className="sm" />
          Attendees
        </Link>
        <Link to={`${base}/volunteers`}>
          <Icon name="shield" className="sm" />
          Volunteers
        </Link>
      </div>
    </article>
  );
}

function Stat({ icon, color = '', label, value, of, sub, bar }) {
  return (
    <div className="card stat">
      <div className="label">
        <span className={`stat-ico ${color}`}>
          <Icon name={icon} />
        </span>
        {label}
      </div>
      <div className="value">
        {value} {of !== undefined && <span className="value-of">/ {of}</span>}
      </div>
      {sub && <div className="sub">{sub}</div>}
      {bar !== undefined && (
        <div className="progress green mt-2">
          <span style={{ width: `${bar}%` }} />
        </div>
      )}
    </div>
  );
}

function FocusPanels({ event }) {
  const { data, error, loading, reload } = useFetch(`/organizer/events/${event.id}/stats`);
  const day = data?.sessions.find((s) => s.start_time.slice(0, 10) >= today())?.start_time.slice(0, 10) || data?.sessions[0]?.start_time.slice(0, 10);
  const sessions = data?.sessions.filter((s) => s.start_time.slice(0, 10) === day) || [];

  return (
    <>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>Seats by session</h3>
            <p className="xs muted">
              {event.title}
              {day && ` · ${formatDay(day)}`}
            </p>
          </div>
          <Link className="small" to={`/organizer/events/${event.id}/sessions`}>
            Manage
          </Link>
        </div>
        <div className="card-body stack seat-list">
          {loading && <span className="muted small">Loading…</span>}
          {error && <LoadError error={error} onRetry={reload} />}
          {sessions.map((s) => (
            <div key={s.id}>
              <div className="row-between small">
                <span className="bold">{s.title}</span>
                {s.taken >= s.seat_limit ? (
                  <span className="badge badge-red">Full</span>
                ) : (
                  <span className="muted nowrap">
                    {s.taken} / {s.seat_limit}
                  </span>
                )}
              </div>
              <SeatBar taken={s.taken} limit={s.seat_limit} className="mt-2" />
              {s.checked_in > 0 && <div className="xs muted mt-1">{s.checked_in} arrived</div>}
            </div>
          ))}
          {data && sessions.length === 0 && <span className="muted small">No sessions yet.</span>}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Recent activity</h3>
        </div>
        <div className="card-body activity">
          {data?.activity.length === 0 && <span className="muted small">Nothing has happened yet.</span>}
          {data?.activity.map((item) => (
            <div className="act" key={`${item.type}-${item.id}`}>
              <span className={`act-ico ${item.type === 'checked_in' ? 'green' : ''}`}>
                <Icon name={item.type === 'checked_in' ? 'check' : 'userplus'} className="sm" />
              </span>
              <div>
                <b>{item.name}</b> {item.type === 'checked_in' ? `was checked in${item.volunteer ? ` by ${item.volunteer}` : ''}` : 'registered'}
                <div className="xs muted">
                  {formatDate(item.at)}, {formatTime(item.at)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export default function OrganizerDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useFetch('/organizer/events');
  const [filter, setFilter] = useState('all');

  if (loading) return <Loading />;
  if (error) return <LoadError error={error} onRetry={reload} />;

  const { events } = data;
  const count = (status) => events.filter((e) => status === 'all' || e.status === status).length;
  const shown = events.filter((e) => filter === 'all' || e.status === filter);
  const focus = pickFocus(events);
  const registrations = events.reduce((sum, e) => sum + e.registration_count, 0);

  return (
    <main className="page">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h1>Welcome back, {user.name.split(' ')[0]}</h1>
            <p className="muted">
              {formatLongDay(today())}
              {focus && (isLive(focus) ? ` · ${focus.title} is live today.` : ` · Next: ${focus.title}, ${formatDate(focus.start_date)}`)}
            </p>
          </div>
          <div>
            <Link className="btn btn-primary" to="/organizer/events/new">
              <Icon name="plus" />
              Create event
            </Link>
          </div>
        </div>

        <div className="layout-grid grid-4 mb-4">
          <Stat icon="cal" label="My events" value={events.length} sub={`${count('published')} published · ${count('draft')} draft · ${count('closed')} closed`} />
          <Stat icon="users" label="Registrations" value={registrations} sub="In all your events" />
          <Stat icon="check" color="green" label="Checked in" value={focus?.checked_in_count ?? 0} of={focus?.registration_count ?? 0} bar={focus ? percent(focus.checked_in_count, focus.registration_count) : 0} />
          <Stat icon="clock" color="yellow" label="Sessions" value={focus?.session_count ?? 0} sub={focus ? focus.title : 'No upcoming event'} />
        </div>

        {events.length === 0 ? (
          <div className="card">
            <Empty icon="cal" title="You have no events yet">
              <p>Create your first event, then add rooms and sessions.</p>
              <Link className="btn btn-primary mt-4" to="/organizer/events/new">
                Create event
              </Link>
            </Empty>
          </div>
        ) : (
          <div className="layout-side mt-6">
            <section>
              <div className="row-between wrap mb-4">
                <h2>My events</h2>
                <div className="seg">
                  {FILTERS.map((name) => (
                    <button key={name} type="button" className={`capitalize ${filter === name ? 'active' : ''}`} aria-pressed={filter === name} onClick={() => setFilter(name)}>
                      {name} <b>{count(name)}</b>
                    </button>
                  ))}
                </div>
              </div>
              {shown.length === 0 && <p className="muted">No {filter} events.</p>}
              <div className="layout-grid grid-2">
                {shown.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
            </section>
            <aside className="stack">{focus && <FocusPanels event={focus} />}</aside>
          </div>
        )}
      </div>
    </main>
  );
}
