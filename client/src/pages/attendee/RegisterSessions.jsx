import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { http, readError } from '../../api/http.js';
import ChatWidget from '../../components/chat/ChatWidget.jsx';
import Icon from '../../components/Icon.jsx';
import SeatBadge from '../../components/SeatBadge.jsx';
import { Alert, Empty, Loading, LoadError } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAutoReload } from '../../hooks/useAutoReload.js';
import { useFetch } from '../../hooks/useFetch.js';
import { daysBetween, formatDateTime, formatDay, formatLongDay, formatTime, now, plural } from '../../utils/format.js';

const LEGEND = [
  ['green', 'Seats available'],
  ['yellow', 'Few seats left'],
  ['red', 'Full'],
  ['grey', 'Clashes with your pick'],
];

const overlaps = (a, b) => a.start_time < b.end_time && b.start_time < a.end_time;

function PickRow({ session, picked, clash, full, started, justFull, onToggle }) {
  const disabled = !picked && Boolean(clash || full || started);
  const classes = ['pick', picked && 'selected', disabled && 'disabled', justFull && 'just-full'].filter(Boolean).join(' ');
  return (
    <label className={classes}>
      <input type="checkbox" checked={picked} disabled={disabled} onChange={onToggle} />
      <div className="s-time">
        {formatTime(session.start_time)}
        <span>{formatTime(session.end_time)}</span>
      </div>
      <div className="s-main">
        <b>{session.title}</b>
        <div className="meta small">
          {session.speaker && <span>{session.speaker}</span>}
          <span>{session.room_name}</span>
        </div>
        {justFull && (
          <div className="clash red">
            <Icon name="alert" className="sm" />
            Became full a moment ago
          </div>
        )}
        {!justFull && clash && (
          <div className={`clash ${picked ? 'red' : ''}`}>
            <Icon name="clock" className="sm" />
            Clashes with “{clash.title}” ({formatTime(clash.start_time)}–{formatTime(clash.end_time)})
          </div>
        )}
        {!clash && started && <div className="clash">Already started</div>}
      </div>
      <SeatBadge session={session} short />
    </label>
  );
}

function Picker({ event, registration, reload }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const held = registration?.session_ids ?? [];
  const [pickedIds, setPickedIds] = useState(held);
  const [lost, setLost] = useState([]); // sessions that became full while choosing
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const alerts = useRef(null);
  useAutoReload(reload, 30);

  const { sessions } = event;
  const days = daysBetween(event.start_date, event.end_date);
  const picked = sessions.filter((s) => pickedIds.includes(s.id));
  const isFull = (s) => s.seats_left <= 0 && !held.includes(s.id);
  const clashOf = (s) => picked.find((p) => p.id !== s.id && overlaps(p, s));
  const hasClash = picked.some(clashOf);
  const time = now();

  const drop = (ids) => {
    setLost(ids);
    setPickedIds((list) => list.filter((id) => !ids.includes(id)));
  };

  // the seat counts were refreshed: take out what is full now
  useEffect(() => {
    const full = picked.filter(isFull).map((s) => s.id);
    if (full.length) drop(full);
  }, [sessions]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (error || lost.length) alerts.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [error, lost]);

  const toggle = (id) => {
    setError(null);
    setLost((list) => list.filter((other) => other !== id));
    setPickedIds((list) => (list.includes(id) ? list.filter((other) => other !== id) : [...list, id]));
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    setLost([]);
    const body = { sessionIds: picked.map((s) => s.id) };
    try {
      const { data } = registration
        ? await http.put(`/registrations/${registration.id}/sessions`, body)
        : await http.post(`/events/${event.id}/register`, body);
      navigate(`/my/tickets/${data.registration.id}`, { state: { done: registration ? 'changed' : 'registered', emailed: data.emailed } });
    } catch (err) {
      const problem = readError(err);
      if (problem.code === 'ALREADY_REGISTERED') {
        navigate('/my/tickets');
        return;
      }
      if (problem.code === 'SESSION_FULL') drop(problem.details.sessionIds);
      else setError(problem);
      if (problem.code !== 'NETWORK_ERROR') reload();
      setBusy(false);
    }
  };

  const unchanged = registration && picked.length === held.length && picked.every((s) => held.includes(s.id));
  const lostTitles = sessions.filter((s) => lost.includes(s.id)).map((s) => `“${s.title}”`);
  const step = picked.length ? 2 : 1;
  const lastDay = event.registration_deadline ? `until ${formatDateTime(event.registration_deadline)}` : 'while registration is open';

  return (
    <main className="page">
      <div className="page-container">
        <div className="crumb">
          <Link to="/">Events</Link> / <Link to={`/events/${event.id}`}>{event.title}</Link> / {registration ? 'Change sessions' : 'Register'}
        </div>
        <div className="page-head">
          <div>
            <h1>{registration ? 'Change your sessions' : 'Choose your sessions'}</h1>
            <p className="muted">Pick what you want to attend. Full sessions and time clashes are blocked for you.</p>
          </div>
          {!registration && (
            <ol className="steps">
              {['Choose sessions', 'Confirm', 'Get QR ticket'].map((label, index) => (
                <li key={label} className={index + 1 === step ? 'current' : index + 1 < step ? 'done' : ''}>
                  <span>{index + 1}</span>
                  {label}
                </li>
              ))}
            </ol>
          )}
        </div>

        <div ref={alerts}>
          {lostTitles.length > 0 && (
            <Alert type="error" className="mb-4" title={`${lostTitles.join(', ')} just became full`}>
              Someone took the last seat while you were choosing. We removed it from your list and refreshed the seat counts. Your other sessions are
              still selected.
            </Alert>
          )}
          {error && <Alert type="error" className="mb-4" title={error.message} />}
        </div>

        <div className="layout-side">
          <div className="stack">
            <div className="legend">
              {LEGEND.map(([color, label]) => (
                <span key={color}>
                  <i className={`lg-dot ${color}`} />
                  {label}
                </span>
              ))}
            </div>
            {days.map((day, index) => {
              const list = sessions.filter((s) => s.start_time.startsWith(day));
              if (!list.length) return null;
              return (
                <section className="card" key={day}>
                  <div className="card-head">
                    <h3>
                      Day {index + 1} · {formatLongDay(day)}
                    </h3>
                    <span className="xs muted">
                      {list.filter((s) => picked.includes(s)).length} of {list.length} selected
                    </span>
                  </div>
                  <div className="pick-list">
                    {list.map((session) => (
                      <PickRow
                        key={session.id}
                        session={session}
                        picked={picked.includes(session)}
                        clash={clashOf(session)}
                        full={isFull(session)}
                        started={session.start_time <= time && !held.includes(session.id)}
                        justFull={lost.includes(session.id)}
                        onToggle={() => toggle(session.id)}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>

          <aside className="stack sticky-side">
            <div className="card">
              <div className="card-head">
                <h3>Your selection</h3>
                <span className="badge badge-blue no-dot">{plural(picked.length, 'session')}</span>
              </div>
              <div className="card-body stack-sm summary" aria-live="polite">
                {picked.length === 0 && <p className="small muted">Nothing selected yet. Pick at least one session.</p>}
                {days.map((day) => {
                  const list = picked.filter((s) => s.start_time.startsWith(day));
                  if (!list.length) return null;
                  return (
                    <div key={day} className="stack-sm summary">
                      <div className="sum-day">{formatDay(day)}</div>
                      {list.map((s) => (
                        <div className="sum-item" key={s.id}>
                          <span>{formatTime(s.start_time)}</span>
                          {s.title}
                        </div>
                      ))}
                    </div>
                  );
                })}
                {picked.length > 0 && !hasClash && (
                  <div className="check-ok mt-2">
                    <Icon name="check" className="sm" />
                    No time clashes in your selection
                  </div>
                )}
                {hasClash && (
                  <Alert type="warn" className="mt-2">
                    Some of your sessions run at the same time. Remove one of them.
                  </Alert>
                )}
              </div>
              <div className="card-foot stack-sm">
                <button type="button" className="btn btn-primary btn-lg btn-block" disabled={busy || !picked.length || hasClash || unchanged} onClick={submit}>
                  {busy ? 'Saving…' : registration ? 'Save changes' : 'Confirm registration'}
                </button>
                <Link className="btn btn-ghost btn-block" to={registration ? `/my/tickets/${registration.id}` : `/events/${event.id}`}>
                  {registration ? 'Back to my ticket' : 'Back to event'}
                </Link>
              </div>
            </div>
            <div className="card">
              <div className="card-body small muted wrap-anywhere">
                <b className="text-1 bold">{registration ? 'Registered as' : 'Registering as'}</b>
                <br />
                {user.name} · {user.email}
                <br />
                You can change sessions {lastDay}.
              </div>
            </div>
          </aside>
        </div>
      </div>
      <ChatWidget event={event} open={chatOpen} onOpenChange={setChatOpen} />
    </main>
  );
}

/** Used for a new registration and for changing the sessions of an existing one. */
export default function RegisterSessions() {
  const { id } = useParams();
  const { data, error, loading, reload } = useFetch(`/events/${id}`);
  const mine = useFetch('/me/registrations');

  if (loading || mine.loading) return <Loading />;
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (mine.error) return <LoadError error={mine.error} onRetry={mine.reload} />;

  const { event } = data;
  if (event.status === 'draft') return <Navigate to={`/events/${id}`} replace />;
  const registration = mine.data.registrations.find((r) => r.event_id === event.id && r.status === 'registered');
  if (!event.registration_open) {
    return (
      <Empty icon="lock" title="Registration for this event is closed">
        <Link className="btn btn-outline mt-4" to={registration ? `/my/tickets/${registration.id}` : `/events/${event.id}`}>
          {registration ? 'View my ticket' : 'Back to event'}
        </Link>
      </Empty>
    );
  }
  return <Picker key={event.id} event={event} registration={registration} reload={reload} />;
}
