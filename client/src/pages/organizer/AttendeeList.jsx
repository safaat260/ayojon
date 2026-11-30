import { useEffect, useState } from 'react';
import { readError } from '../../api/http.js';
import Icon from '../../components/Icon.jsx';
import { useOwnEvent } from '../../components/Layout.jsx';
import { Alert, Empty, Loading, LoadError } from '../../components/ui.jsx';
import { useAutoReload } from '../../hooks/useAutoReload.js';
import { useFetch } from '../../hooks/useFetch.js';
import { downloadFile } from '../../utils/download.js';
import { formatDate, formatDay, formatTime, initials, percent, plural, today } from '../../utils/format.js';

const NO_FILTERS = { q: '', sessionId: '', checkedIn: '' };
const phoneText = (phone) => phone.replace(/^(\d{5})(\d{6})$/, '$1-$2');
const timeText = (value) => (value.startsWith(today()) ? formatTime(value) : `${formatDay(value)}, ${formatTime(value)}`);

/** "Smart Computing 2026" -> "smart-computing-2026". Bangla letters stay. */
const fileName = (event, what) => `${event.title.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'event'}-${what}.csv`;

function Stat({ icon, color = '', label, value, children }) {
  return (
    <div className="card stat">
      <div className="label">
        <span className={`stat-ico ${color}`}>
          <Icon name={icon} />
        </span>
        {label}
      </div>
      <div className="value">{value}</div>
      {children}
    </div>
  );
}

function Summary({ summary }) {
  const missing = summary.registered - summary.checked_in;
  return (
    <div className="layout-grid grid-4 mb-4">
      <Stat icon="users" label="Registered" value={summary.registered}>
        <div className="sub">Active registrations</div>
      </Stat>
      <Stat icon="check" color="green" label="Checked in" value={summary.checked_in}>
        <div className="progress green mt-2">
          <span style={{ width: `${percent(summary.checked_in, summary.registered)}%` }} />
        </div>
      </Stat>
      <Stat icon="clock" color="yellow" label="Not arrived" value={missing}>
        <div className="sub">{percent(missing, summary.registered)}% of registered</div>
      </Stat>
      <Stat icon="x" color="grey" label="Cancelled" value={summary.cancelled}>
        <div className="sub">Not counted above</div>
      </Stat>
    </div>
  );
}

function SeatTable({ event }) {
  const { data, reload } = useFetch(`/organizer/events/${event.id}/stats`);
  useAutoReload(reload, 30);
  if (!data?.sessions.length) return null;
  const room = (id) => event.sessions.find((s) => s.id === id)?.room_name;
  return (
    <section className="card mt-6">
      <div className="card-head">
        <div>
          <h3>Seats used per session</h3>
          <p className="xs muted">Registered vs. seat limit, and how many have arrived at the venue</p>
        </div>
      </div>
      <div className="table-wrap">
        <table className="data-table rsp">
          <thead>
            <tr>
              <th>Session</th>
              <th>Room</th>
              <th>Registered / Limit</th>
              <th>Arrived at venue</th>
            </tr>
          </thead>
          <tbody>
            {data.sessions.map((s) => (
              <tr key={s.id}>
                <td className="cell-main">
                  <b className="bold">
                    {formatDay(s.start_time)} {formatTime(s.start_time)} · {s.title}
                  </b>
                </td>
                <td data-label="Room">{room(s.id)}</td>
                <td data-label="Registered">
                  <span>
                    {s.taken >= s.seat_limit && <span className="badge badge-red mr-2">Full</span>}
                    {s.taken} / {s.seat_limit}
                  </span>
                </td>
                <td data-label="Arrived">{s.checked_in}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function AttendeeList() {
  const { event } = useOwnEvent();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [query, setQuery] = useState({ ...NO_FILTERS, page: 1 });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(null);

  // wait until the organizer stops typing
  useEffect(() => {
    const timer = setTimeout(() => setQuery({ ...filters, q: filters.q.trim(), page: 1 }), 300);
    return () => clearTimeout(timer);
  }, [filters]);

  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== ''));
  const { data, error, loading, reload } = useFetch(`/events/${event.id}/attendees?${params}`);
  const [last, setLast] = useState(null); // keeps the table on the screen while the next page loads
  useEffect(() => {
    if (data) setLast(data);
  }, [data]);
  useAutoReload(reload, 30);

  const exportCsv = async (what) => {
    setExporting(true);
    setExportError(null);
    try {
      await downloadFile(`/events/${event.id}/export/${what}.csv`, fileName(event, what));
    } catch (err) {
      setExportError(readError(err));
    } finally {
      setExporting(false);
    }
  };

  const list = data || last;
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!list) return <Loading />;

  const filtered = Boolean(query.q || query.sessionId || query.checkedIn);
  const setFilter = (name) => (e) => setFilters({ ...filters, [name]: e.target.value });
  const first = (list.page - 1) * list.pageSize + 1;

  return (
    <main className="page">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h1>Attendees</h1>
            <p className="muted">Updates every 30 seconds</p>
          </div>
          <div className="row wrap">
            <button type="button" className="btn btn-outline" disabled={exporting} onClick={() => exportCsv('schedule')}>
              <Icon name="file" className="sm" />
              Export schedule (CSV)
            </button>
            <button type="button" className="btn btn-primary" disabled={exporting} onClick={() => exportCsv('attendees')}>
              <Icon name="download" className="sm" />
              Export attendees (CSV)
            </button>
          </div>
        </div>
        {exportError && <Alert type="error" className="mb-4" title={exportError.message} />}

        <Summary summary={list.summary} />

        <section className="card">
          <div className="toolbar">
            <div className="input-icon">
              <Icon name="search" className="sm" />
              <input
                className="input"
                type="search"
                aria-label="Search attendees"
                placeholder="Search name, email or phone"
                maxLength={100}
                value={filters.q}
                onChange={setFilter('q')}
              />
            </div>
            <select className="select" aria-label="Filter by session" value={filters.sessionId} onChange={setFilter('sessionId')}>
              <option value="">All sessions</option>
              {event.sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
            <select className="select" aria-label="Filter by status" value={filters.checkedIn} onChange={setFilter('checkedIn')}>
              <option value="">All statuses</option>
              <option value="yes">Checked in</option>
              <option value="no">Not checked in</option>
            </select>
          </div>

          {list.attendees.length === 0 ? (
            <Empty icon="users" title={filtered ? 'No attendee matches' : 'Nobody has registered yet'}>
              {filtered ? (
                <button type="button" className="btn btn-outline btn-sm mt-2" onClick={() => setFilters(NO_FILTERS)}>
                  Clear filters
                </button>
              ) : (
                'New registrations appear here.'
              )}
            </Empty>
          ) : (
            <div className={`table-wrap ${loading ? 'opacity-60' : ''}`}>
              <table className="data-table rsp">
                <thead>
                  <tr>
                    <th>Attendee</th>
                    <th>Phone</th>
                    <th>Sessions</th>
                    <th>Registered</th>
                    <th>Checked in</th>
                  </tr>
                </thead>
                <tbody>
                  {list.attendees.map((a) => (
                    <tr key={a.id}>
                      <td className="cell-main">
                        <div className="person">
                          <span className="avatar">{initials(a.name)}</span>
                          <div className="min-w-0">
                            <b>{a.name}</b>
                            <span className="wrap-anywhere">{a.email}</span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Phone" className="nowrap">
                        {phoneText(a.phone)}
                      </td>
                      <td data-label="Sessions">
                        <span className="badge badge-blue no-dot" title={a.sessions.join('\n')}>
                          {plural(a.sessions.length, 'session')}
                        </span>
                      </td>
                      <td data-label="Registered" className="nowrap">
                        {formatDate(a.created_at)}
                      </td>
                      <td data-label="Checked in">
                        {a.checked_in_at ? (
                          <span className="badge badge-green">{timeText(a.checked_in_at)}</span>
                        ) : (
                          <span className="badge badge-grey">Not yet</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.attendees.length > 0 && (
            <div className="card-foot pager">
              <span className="small muted">
                Showing {first}–{first + list.attendees.length - 1} of {list.total}
              </span>
              {list.pages > 1 && (
                <div className="row ml-auto">
                  <button type="button" className="btn btn-outline btn-sm" disabled={list.page <= 1} onClick={() => setQuery({ ...query, page: list.page - 1 })}>
                    <Icon name="left" className="sm" />
                    Prev
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" disabled={list.page >= list.pages} onClick={() => setQuery({ ...query, page: list.page + 1 })}>
                    Next
                    <Icon name="right" className="sm" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        <SeatTable event={event} />
      </div>
    </main>
  );
}
