import { useState } from 'react';
import { Link } from 'react-router-dom';
import { http, readError } from '../../api/http.js';
import Icon from '../../components/Icon.jsx';
import { useOwnEvent } from '../../components/Layout.jsx';
import { Alert, Empty, FieldError, Modal, SeatBar } from '../../components/ui.jsx';
import { daysBetween, formatDateRange, formatDay, formatTime, plural } from '../../utils/format.js';

const CODE_FIELDS = { INVALID_TIME: ['start', 'end'], ROOM_CLASH: ['room_id', 'start', 'end'], SEAT_LIMIT_TOO_LOW: ['seat_limit'] };

function emptySession(event, day) {
  const room = event.rooms[0];
  return { title: '', speaker: '', description: '', room_id: room.id, day, start: '09:00', end: '10:00', seat_limit: room.capacity };
}

const toForm = (s) => ({
  title: s.title,
  speaker: s.speaker || '',
  description: s.description || '',
  room_id: s.room_id,
  day: s.start_time.slice(0, 10),
  start: formatTime(s.start_time),
  end: formatTime(s.end_time),
  seat_limit: s.seat_limit,
});

function SessionModal({ event, session, day, onClose, onSaved }) {
  const [form, setForm] = useState(() => (session ? toForm(session) : emptySession(event, day)));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (name) => (e) => {
    setForm({ ...form, [name]: e.target.value });
    setError(null);
  };
  const setRoom = (e) => {
    const room = event.rooms.find((r) => r.id === Number(e.target.value));
    setForm({ ...form, room_id: room.id, seat_limit: session ? form.seat_limit : room.capacity });
    setError(null);
  };
  const marked = (name) => (CODE_FIELDS[error?.code]?.includes(name) || error?.details?.[name] ? 'is-error' : '');

  const changed = session && ['title', 'room_id', 'day', 'start', 'end'].some((key) => String(form[key]) !== String(toForm(session)[key]));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { day: date, start, end, ...rest } = form;
    const body = { ...rest, start_time: `${date} ${start}`, end_time: `${date} ${end}` };
    try {
      const { data } = session ? await http.put(`/sessions/${session.id}`, body) : await http.post(`/events/${event.id}/sessions`, body);
      onSaved(session ? data : null);
    } catch (err) {
      setError(readError(err));
      setBusy(false);
    }
  };

  return (
    <Modal
      title={session ? 'Edit session' : 'Add session'}
      subtitle={session ? `${session.title} · ${plural(session.taken, 'attendee')}` : event.title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="session-form" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : session ? 'Save changes' : 'Add session'}
          </button>
        </>
      }
    >
      {error && <Alert type="error" title={error.message} />}
      <form id="session-form" className="form-grid" onSubmit={save}>
        <div className="field full">
          <label htmlFor="s-title">Session title</label>
          <input id="s-title" className={`input ${marked('title')}`} required minLength={3} maxLength={200} value={form.title} onChange={set('title')} />
          <FieldError>{error?.details?.title}</FieldError>
        </div>
        <div className="field">
          <label htmlFor="s-speaker">Speaker</label>
          <input id="s-speaker" className="input" maxLength={150} value={form.speaker} onChange={set('speaker')} />
        </div>
        <div className="field">
          <label htmlFor="s-room">Room</label>
          <select id="s-room" className={`select ${marked('room_id') && 'is-error-sel'}`} value={form.room_id} onChange={setRoom}>
            {event.rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} ({room.capacity} seats)
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="s-day">Date</label>
          <select id="s-day" className="select" value={form.day} onChange={set('day')}>
            {daysBetween(event.start_date, event.end_date).map((date, i) => (
              <option key={date} value={date}>
                Day {i + 1} · {formatDay(date)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="s-seats">Seat limit</label>
          <input id="s-seats" className={`input ${marked('seat_limit')}`} type="number" min={Math.max(1, session?.taken || 1)} required value={form.seat_limit} onChange={set('seat_limit')} />
          {session?.taken > 0 && <span className="hint">Can't be lower than {session.taken} (already registered)</span>}
        </div>
        <div className="field">
          <label htmlFor="s-start">Start time</label>
          <input id="s-start" className={`input ${marked('start')}`} type="time" required value={form.start} onChange={set('start')} />
        </div>
        <div className="field">
          <label htmlFor="s-end">End time</label>
          <input id="s-end" className={`input ${marked('end')}`} type="time" required value={form.end} onChange={set('end')} />
        </div>
        <div className="field full">
          <label htmlFor="s-desc">Description</label>
          <textarea id="s-desc" className="textarea" maxLength={5000} value={form.description} onChange={set('description')} />
        </div>
      </form>
      {changed && session.taken > 0 && (
        <Alert type="warn" icon="mail">
          {plural(session.taken, 'attendee')} who picked this session will get an email about the change.
        </Alert>
      )}
    </Modal>
  );
}

function DeleteModal({ session, onClose, onDeleted }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await http.delete(`/sessions/${session.id}`);
      onDeleted();
    } catch (err) {
      setError(readError(err));
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Delete this session?"
      subtitle={session.title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={remove}>
            Delete session
          </button>
        </>
      }
    >
      {error && <Alert type="error" title={error.message} />}
      {session.taken > 0 ? (
        <Alert type="warn" icon="mail">
          {plural(session.taken, 'attendee')} picked this session. It will be removed from their tickets and they will be emailed.
        </Alert>
      ) : (
        <p>Nobody has picked this session yet. It cannot be restored.</p>
      )}
    </Modal>
  );
}

export default function SessionManager() {
  const { event, reload } = useOwnEvent();
  const days = daysBetween(event.start_date, event.end_date);
  const [day, setDay] = useState(days[0]);
  const [room, setRoom] = useState('all');
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);

  const onDay = (date) => event.sessions.filter((s) => s.start_time.slice(0, 10) === date);
  const shown = onDay(day).filter((s) => room === 'all' || s.room_id === Number(room));

  const finish = (text) => {
    setDialog(null);
    setNotice(text);
    reload();
  };
  const onSaved = (result) => {
    const parts = [];
    if (result?.notified) parts.push(`${plural(result.notified, 'attendee')} will get an email.`);
    if (result?.clashing) parts.push(`${plural(result.clashing, 'attendee')} now has another session at the same time.`);
    finish({ type: result?.clashing ? 'warn' : 'ok', title: 'Session saved', text: parts.join(' ') });
  };

  return (
    <main className="page">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h1>Sessions</h1>
            <p className="muted">
              {plural(event.sessions.length, 'session')} · {plural(event.rooms.length, 'room')} · {formatDateRange(event.start_date, event.end_date)}
            </p>
          </div>
          <div>
            <button type="button" className="btn btn-primary" disabled={event.rooms.length === 0} onClick={() => setDialog({ type: 'edit' })}>
              <Icon name="plus" />
              Add session
            </button>
          </div>
        </div>

        {event.rooms.length === 0 && (
          <Alert type="warn" className="mb-4" title="Add a room first">
            Every session needs a room. <Link to={`/organizer/events/${event.id}/edit`}>Add rooms in Details</Link>.
          </Alert>
        )}
        {notice ? (
          <Alert type={notice.type} className="mb-4" title={notice.title}>
            {notice.text}
          </Alert>
        ) : (
          <Alert type="info" icon="mail" className="mb-4">
            When you change a session's time, room or title, or delete it, everyone who picked it gets an email.
          </Alert>
        )}

        <div className="card">
          <div className="toolbar">
            <div className="seg">
              {days.map((date, i) => (
                <button key={date} type="button" className={day === date ? 'active' : ''} aria-pressed={day === date} onClick={() => setDay(date)}>
                  Day {i + 1} · {formatDay(date)} <b>{onDay(date).length}</b>
                </button>
              ))}
            </div>
            <select className="select ml-auto" aria-label="Filter by room" value={room} onChange={(e) => setRoom(e.target.value)}>
              <option value="all">All rooms</option>
              {event.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          {shown.length === 0 ? (
            <Empty icon="cal" title="No sessions here yet" />
          ) : (
            <div className="table-wrap">
              <table className="data-table rsp">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Session</th>
                    <th>Room</th>
                    <th>Seats</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((s) => (
                    <tr key={s.id}>
                      <td className="nowrap" data-label="Time">
                        <b>
                          {formatTime(s.start_time)} – {formatTime(s.end_time)}
                        </b>
                      </td>
                      <td className="cell-main">
                        <b>{s.title}</b>
                        {s.speaker && (
                          <div className="xs muted">
                            <Icon name="mic" className="sm" /> {s.speaker}
                          </div>
                        )}
                      </td>
                      <td data-label="Room">{s.room_name}</td>
                      <td data-label="Seats">
                        <div className="seat-cell">
                          <span>
                            {s.seats_left === 0 && <span className="badge badge-red">Full</span>}
                            {s.taken} / {s.seat_limit}
                          </span>
                          <SeatBar taken={s.taken} limit={s.seat_limit} />
                        </div>
                      </td>
                      <td className="text-right actions">
                        <button type="button" className="icon-btn" aria-label={`Edit ${s.title}`} onClick={() => setDialog({ type: 'edit', session: s })}>
                          <Icon name="edit" />
                        </button>
                        <button type="button" className="icon-btn danger" aria-label={`Delete ${s.title}`} onClick={() => setDialog({ type: 'delete', session: s })}>
                          <Icon name="trash" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {dialog?.type === 'edit' && <SessionModal event={event} session={dialog.session} day={day} onClose={() => setDialog(null)} onSaved={onSaved} />}
      {dialog?.type === 'delete' && (
        <DeleteModal session={dialog.session} onClose={() => setDialog(null)} onDeleted={() => finish({ type: 'ok', title: 'Session deleted' })} />
      )}
    </main>
  );
}
