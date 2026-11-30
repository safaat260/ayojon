import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { http, readError } from '../../api/http.js';
import CounterPill from '../../components/checkin/CounterPill.jsx';
import Icon from '../../components/Icon.jsx';
import { Alert, Empty, Loading, LoadError } from '../../components/ui.jsx';
import { useAssignedEvent } from '../../hooks/useAssignedEvent.js';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDay, formatTime, initials, plural, today } from '../../utils/format.js';

const FILTERS = [
  ['all', 'All', () => true],
  ['no', 'Not checked in', (person) => !person.checked_in_at],
  ['yes', 'Checked in', (person) => person.checked_in_at],
];

const timeText = (value) => (value.startsWith(today()) ? formatTime(value) : `${formatDay(value)}, ${formatTime(value)}`);

/** Marks the searched text inside a name or email. */
function Highlight({ text, search }) {
  const index = text.toLowerCase().indexOf(search.toLowerCase());
  if (!search || index < 0) return text;
  return (
    <>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + search.length)}</mark>
      {text.slice(index + search.length)}
    </>
  );
}

function List({ event, stats, reloadStats }) {
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [doneId, setDoneId] = useState(null);
  const [notice, setNotice] = useState(null);

  // wait until the volunteer stops typing
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const ready = search.length >= 2;
  const { data, error, loading, reload } = useFetch(ready ? `/events/${event.id}/checkin/search?q=${encodeURIComponent(search)}` : null);
  const people = data?.attendees ?? [];
  const shown = people.filter(FILTERS.find(([key]) => key === filter)[2]);

  const checkIn = async (person) => {
    setBusyId(person.id);
    setNotice(null);
    try {
      const { data: answer } = await http.post(`/registrations/${person.id}/checkin`);
      setDoneId(person.id);
      setNotice({ type: 'ok', title: `${person.name} checked in`, text: `${formatTime(answer.ticket.checked_in_at)} · Ticket ${answer.ticket.code}` });
    } catch (err) {
      const problem = readError(err);
      if (problem.code === 'ALREADY_CHECKED_IN') {
        const { ticket } = problem.details;
        setNotice({
          type: 'warn',
          title: `${person.name} was already checked in`,
          text: `${timeText(ticket.checked_in_at)} by ${ticket.by_me ? 'you' : ticket.checked_in_by}`,
        });
      } else setNotice({ type: 'error', title: problem.message });
    } finally {
      setBusyId(null);
      reload();
      reloadStats();
    }
  };

  return (
    <main className="page">
      <div className="page-container">
        <div className="crumb">
          <Link to="/volunteer">My events</Link> / {event.title} / Manual check-in
        </div>
        <div className="page-head">
          <div>
            <h1>Manual check-in</h1>
            <p className="muted">Use this when a QR code can't be scanned. Search by name, email, phone or ticket code.</p>
          </div>
          <div className="row wrap">
            <CounterPill stats={stats} />
            <Link className="btn btn-primary" to={`/volunteer/events/${event.id}/scan`}>
              <Icon name="qr" className="sm" />
              Back to scanner
            </Link>
          </div>
        </div>

        {notice && (
          <Alert type={notice.type} className="mb-4" title={notice.title}>
            {notice.text}
          </Alert>
        )}

        <section className="card">
          <div className="toolbar">
            <div className="input-icon search-lg">
              <Icon name="search" className="sm" />
              <input
                className="input"
                type="search"
                aria-label="Search attendees"
                placeholder="Name, email, phone or ticket code"
                maxLength={100}
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </div>
            <div className="seg" role="group" aria-label="Filter">
              {FILTERS.map(([key, label]) => (
                <button key={key} type="button" className={filter === key ? 'active' : ''} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {!ready && <Empty icon="search" title="Search for an attendee">Type at least 2 letters.</Empty>}
          {ready && loading && <Loading />}
          {ready && error && <LoadError error={error} onRetry={reload} />}
          {ready && data && (
            <>
              <div className="result-count" role="status">
                {plural(shown.length, 'result')} for “{search}”
                {people.length >= data.limit && `, only the first ${data.limit} are shown`}
              </div>
              {shown.length === 0 ? (
                <Empty icon="users" title="No attendee found">
                  {people.length ? 'Choose another filter.' : 'Check the spelling, or ask for the email they registered with.'}
                </Empty>
              ) : (
                <div className="table-wrap">
                  <table className="data-table rsp">
                    <thead>
                      <tr>
                        <th>Attendee</th>
                        <th>Phone</th>
                        <th>Ticket</th>
                        <th>Sessions</th>
                        <th className="text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((person) => (
                        <tr key={person.id} className={person.id === doneId ? 'row-done' : ''}>
                          <td className="cell-main">
                            <div className="person">
                              <span className="avatar">{initials(person.name)}</span>
                              <div className="min-w-0">
                                <b>
                                  <Highlight text={person.name} search={search} />
                                </b>
                                <span className="wrap-anywhere">
                                  <Highlight text={person.email} search={search} />
                                </span>
                              </div>
                            </div>
                          </td>
                          <td data-label="Phone" className="mono">
                            {person.phone}
                          </td>
                          <td data-label="Ticket" className="mono">
                            {person.code}
                          </td>
                          <td data-label="Sessions">{person.session_count}</td>
                          <td className="text-right" data-label="Status">
                            {person.checked_in_at ? (
                              <span className="badge badge-green">Checked in {timeText(person.checked_in_at)}</span>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={busyId !== null}
                                onClick={() => checkIn(person)}
                                aria-label={`Check in ${person.name}`}
                              >
                                <Icon name="check" className="sm" />
                                {busyId === person.id ? 'Saving…' : 'Check in'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
          <div className="card-foot small muted">
            <span>
              <Icon name="lock" className="sm" /> Phone numbers are partly hidden to protect attendee privacy.
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function ManualCheckin() {
  const { event, error, loading, reload, stats, reloadStats } = useAssignedEvent();
  if (loading) return <Loading />;
  if (error) return <LoadError error={error} onRetry={reload} />;
  return <List key={event.id} event={event} stats={stats} reloadStats={reloadStats} />;
}
