import { Link } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import { Empty, Loading, LoadError } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAutoReload } from '../../hooks/useAutoReload.js';
import { useFetch } from '../../hooks/useFetch.js';
import { dayNumber, daysBetween, formatDateRange, formatDay, formatLongDay, formatTime, monthName, now, percent, plural, today } from '../../utils/format.js';

const TIPS = [
  ['green', <><b>Green</b> means checked in. Let them in.</>],
  ['yellow', <><b>Yellow</b> means the ticket was already used. Send them to the help desk.</>],
  ['red', <><b>Red</b> means an invalid ticket or a different event.</>],
  ['grey', <>If the camera can't read a code, use <b>Manual check-in</b> and search by name or phone.</>],
];

const isToday = (event) => event.start_date <= today() && event.end_date >= today();

/** The event of today, otherwise the next one. */
function FocusEvent({ event }) {
  const live = isToday(event);
  const day = daysBetween(event.start_date, event.end_date).indexOf(today()) + 1;
  const when = event.today_start
    ? `${formatDay(event.today_start)} · ${formatTime(event.today_start)} – ${formatTime(event.today_end)}`
    : formatDateRange(event.start_date, event.end_date);
  return (
    <section className="card today-card">
      <div className={`today-top c${(event.id % 3) + 1}`}>
        <div>
          <span className={`badge on-dark ${live ? 'badge-green' : 'badge-blue'}`}>{live ? `Today · Day ${day}` : 'Next event'}</span>
          <h2 className="mt-2">{event.title}</h2>
          <div className="meta on-dark small mt-2">
            <span>
              <Icon name="cal" className="sm" />
              {when}
            </span>
            <span>
              <Icon name="pin" className="sm" />
              {event.venue}
            </span>
          </div>
        </div>
        <div className="big-count">
          <b>{event.checked_in}</b>
          <span> / {event.registered}</span>
          <div className="xs">checked in</div>
        </div>
      </div>
      <div className="card-body">
        <div className="progress green tall">
          <span style={{ width: `${percent(event.checked_in, event.registered)}%` }} />
        </div>
        <div className="layout-grid grid-3 mt-4 tiny-stats">
          <div>
            <span>Not arrived yet</span>
            <b>{event.registered - event.checked_in}</b>
          </div>
          <div>
            <span>Checked in by you</span>
            <b>{event.my_check_ins}</b>
          </div>
          <div>
            <span>Your last check-in</span>
            <b>
              {event.my_last_check_in
                ? event.my_last_check_in.startsWith(today())
                  ? formatTime(event.my_last_check_in)
                  : formatDay(event.my_last_check_in)
                : '–'}
            </b>
          </div>
        </div>
        <div className="row wrap mt-6 cta-row">
          <Link className="btn btn-primary btn-lg" to={`/volunteer/events/${event.id}/scan`}>
            <Icon name="qr" />
            Start scanning
          </Link>
          <Link className="btn btn-outline btn-lg" to={`/volunteer/events/${event.id}/checkin-list`}>
            <Icon name="search" />
            Manual check-in
          </Link>
        </div>
      </div>
    </section>
  );
}

function OtherEvent({ event }) {
  const past = event.end_date < today();
  return (
    <article className={`card vol-ev ${past ? 'past' : ''}`}>
      <div className={`ri-date ${past ? 'c4' : `c${(event.id % 3) + 1}`}`}>
        <b>{dayNumber(event.start_date)}</b>
        <span>{monthName(event.start_date)}</span>
      </div>
      <div className="ve-main">
        <b>{event.title}</b>
        <div className="meta small">
          <span>
            <Icon name="cal" className="sm" />
            {formatDateRange(event.start_date, event.end_date)}
            {event.first_start && ` · ${formatTime(event.first_start)}`}
          </span>
          <span>
            <Icon name="pin" className="sm" />
            {event.venue}
          </span>
        </div>
      </div>
      <div className="ve-count">
        <b>
          {event.checked_in} / {event.registered}
        </b>
        <span>checked in</span>
      </div>
      {past ? (
        <>
          <span className="badge badge-grey no-dot">Over</span>
          <span />
        </>
      ) : (
        <>
          <span className={`badge ${isToday(event) ? 'badge-green' : 'badge-blue'}`}>{isToday(event) ? 'Today' : 'Upcoming'}</span>
          <Link className="btn btn-outline btn-sm" to={`/volunteer/events/${event.id}/scan`} aria-label={`Open ${event.title}`}>
            Open
          </Link>
        </>
      )}
    </article>
  );
}

export default function VolunteerDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useFetch('/volunteer/events');
  useAutoReload(reload, 20);

  if (loading) return <Loading />;
  if (error) return <LoadError error={error} onRetry={reload} />;

  const open = data.events.filter((event) => event.end_date >= today());
  const past = data.events.filter((event) => event.end_date < today()).reverse();
  const focus = open.find(isToday) || open[0];
  const others = [...open.filter((event) => event !== focus), ...past];

  return (
    <main className="page">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h1>Hi {user.name.split(' ')[0]}, ready for check-in?</h1>
            <p className="muted">
              You are assigned to {plural(open.length, 'upcoming event')}. {formatLongDay(today())} · {formatTime(now())}
            </p>
          </div>
        </div>

        {focus ? (
          <FocusEvent event={focus} />
        ) : (
          <div className="card">
            <Empty icon="cal" title="No upcoming events yet">
              Ask the organizer to add <b className="wrap-anywhere">{user.email}</b> as a volunteer. The event then appears here.
            </Empty>
          </div>
        )}

        <div className="layout-side mt-6">
          <section className="stack">
            <h2>Other assigned events</h2>
            {others.length === 0 && <p className="muted small">No other events.</p>}
            {others.map((event) => (
              <OtherEvent key={event.id} event={event} />
            ))}
          </section>
          <aside className="card">
            <div className="card-head">
              <h3>Check-in tips</h3>
            </div>
            <div className="card-body tips">
              {TIPS.map(([color, text]) => (
                <div key={color}>
                  <span className={`tip-dot ${color}`} />
                  <div>{text}</div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
