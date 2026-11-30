import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { http, readError } from '../../api/http.js';
import Icon from '../../components/Icon.jsx';
import { useOwnEvent } from '../../components/Layout.jsx';
import { Alert, FieldError, Modal } from '../../components/ui.jsx';
import { formatDateTime, toInputDateTime } from '../../utils/format.js';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft', text: 'Only you can see it' },
  { value: 'published', label: 'Published', text: 'Visible, open for registration' },
  { value: 'closed', label: 'Closed', text: 'Registration is closed' },
];

const EMPTY = { title: '', description: '', venue: '', start_date: '', end_date: '', registration_deadline: '', contact_email: '', extra_info: '' };

const fromEvent = (event) => ({
  ...Object.fromEntries(Object.keys(EMPTY).map((key) => [key, event[key] ?? ''])),
  registration_deadline: toInputDateTime(event.registration_deadline),
});

let roomKey = 0;
const newRoom = (room = { name: '', capacity: '' }) => ({ key: ++roomKey, ...room });

/** Saves the difference between the rooms in the form and the saved rooms. */
async function saveRooms(eventId, saved, rooms) {
  for (const room of rooms) {
    const body = { name: room.name, capacity: room.capacity };
    const old = saved.find((r) => r.id === room.id);
    if (!old) await http.post(`/events/${eventId}/rooms`, body);
    else if (old.name !== room.name || Number(old.capacity) !== Number(room.capacity)) await http.put(`/rooms/${room.id}`, body);
  }
  for (const old of saved) {
    if (!rooms.some((room) => room.id === old.id)) await http.delete(`/rooms/${old.id}`);
  }
}

function Field({ id, label, required, error, hint, full, children }) {
  return (
    <div className={`field ${full ? 'full' : ''}`}>
      <label htmlFor={id}>
        {label} {required && <span className="req">*</span>}
      </label>
      {children}
      {error ? <FieldError>{error}</FieldError> : hint && <span className="hint">{hint}</span>}
    </div>
  );
}

function Form({ event, reload }) {
  const navigate = useNavigate();
  const [form, setForm] = useState(() => (event ? fromEvent(event) : EMPTY));
  const [rooms, setRooms] = useState(() => (event ? event.rooms.map(newRoom) : [newRoom()]));
  const [status, setStatus] = useState(event?.status || 'draft');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const set = (name) => (e) => {
    setForm({ ...form, [name]: e.target.value });
    setErrors({ ...errors, [name]: undefined });
    setMessage(null);
  };
  const setRoom = (key, name, value) => {
    setRooms(rooms.map((room) => (room.key === key ? { ...room, [name]: value } : room)));
    setMessage(null);
  };
  const input = (name) => ({ id: name, value: form[name], onChange: set(name), className: `input ${errors[name] ? 'is-error' : ''}` });

  const filledRooms = rooms.filter((room) => room.id || room.name.trim() || room.capacity !== '');
  const checks = [
    ['Title, venue and dates', form.title && form.venue && form.start_date && form.end_date],
    ['At least one room', filledRooms.length > 0],
    ['At least one session', event?.sessions.length > 0],
    ['Contact email for questions', form.contact_email],
  ];
  const ready = checks.filter(([, ok]) => ok).length;

  /** After an error: rooms that could not be deleted come back, saved ones get their id, unsaved ones stay. */
  const syncRooms = async () => {
    try {
      const { data } = await http.get(`/events/${event.id}`);
      const unsaved = filledRooms.filter((room) => !room.id);
      const kept = data.event.rooms.map((saved) => {
        const typed = filledRooms.find((room) => room.id === saved.id);
        if (typed) return typed;
        const index = unsaved.findIndex((room) => room.name.trim() === saved.name);
        if (index >= 0) unsaved.splice(index, 1);
        return newRoom(saved);
      });
      setRooms([...kept, ...unsaved]);
    } catch {
      // the server cannot be reached: keep what the user typed
    }
  };

  const save = async (next) => {
    setErrors({});
    setMessage(null);
    const badRoom = filledRooms.find((room) => !room.name.trim() || !(Number(room.capacity) >= 1) || !Number.isInteger(Number(room.capacity)));
    if (badRoom) {
      setErrors({ rooms: 'Every room needs a name and a capacity of at least 1.' });
      return;
    }
    setBusy(true);
    try {
      if (!event) {
        const { data } = await http.post('/events', { ...form, rooms: filledRooms.map(({ name, capacity }) => ({ name, capacity })) });
        navigate(next === 'sessions' ? `/organizer/events/${data.event.id}/sessions` : '/organizer');
        return;
      }
      await http.put(`/events/${event.id}`, form);
      await saveRooms(event.id, event.rooms, filledRooms);
      if (status !== event.status) await http.patch(`/events/${event.id}/status`, { status });
      const { data } = await http.get(`/events/${event.id}`);
      setRooms(data.event.rooms.map(newRoom));
      setMessage({ type: 'ok', title: 'Changes saved' });
      reload();
    } catch (err) {
      const { message: text, details } = readError(err);
      if (details) setErrors(details);
      setMessage({ type: 'error', title: text });
      if (event) {
        setStatus(event.status);
        await syncRooms();
        reload();
      }
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await http.delete(`/events/${event.id}`);
      navigate('/organizer');
    } catch (err) {
      setDeleting(false);
      setMessage({ type: 'error', title: readError(err).message });
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <form
        className="page-container"
        onSubmit={(e) => {
          e.preventDefault();
          save('sessions');
        }}
      >
        <div className="page-head">
          <div>
            <div className="crumb">
              <Link to="/organizer">Dashboard</Link> / {event ? 'Edit' : 'New event'}
            </div>
            <h1>{event ? 'Edit event details' : 'Create a new event'}</h1>
            <p className="muted">{event ? 'Saved changes appear on the public event page right away.' : 'Fill in the basics. You can add sessions after saving.'}</p>
          </div>
          <div className="row wrap">
            <Link className="btn btn-outline" to="/organizer">
              Cancel
            </Link>
            {!event && (
              <button type="button" className="btn btn-outline" disabled={busy} onClick={(e) => e.currentTarget.form.reportValidity() && save('dashboard')}>
                Save as draft
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Saving…' : event ? 'Save changes' : 'Save & add sessions'}
            </button>
          </div>
        </div>

        {message && <Alert type={message.type} title={message.title} className="mb-4" />}

        <div className="layout-side">
          <div className="stack">
            <section className="card">
              <div className="card-head">
                <div>
                  <h3>Basic information</h3>
                  <p className="xs muted">Shown on the public event page.</p>
                </div>
              </div>
              <div className="card-body form-grid">
                <Field id="title" label="Event title" required full error={errors.title}>
                  <input {...input('title')} required maxLength={200} />
                </Field>
                <Field id="description" label="Description" full error={errors.description}>
                  <textarea {...input('description')} className="textarea" maxLength={5000} />
                </Field>
                <Field id="venue" label="Venue" required full error={errors.venue}>
                  <div className="input-icon">
                    <Icon name="pin" className="sm" />
                    <input {...input('venue')} required maxLength={255} />
                  </div>
                </Field>
                <Field id="start_date" label="Start date" required error={errors.start_date}>
                  <input {...input('start_date')} type="date" required />
                </Field>
                <Field id="end_date" label="End date" required error={errors.end_date}>
                  <input {...input('end_date')} type="date" required min={form.start_date || undefined} />
                </Field>
                <Field id="registration_deadline" label="Registration deadline" error={errors.registration_deadline} hint="Attendees can't register or change sessions after this.">
                  <input {...input('registration_deadline')} type="datetime-local" />
                </Field>
                <Field id="contact_email" label="Contact email" required error={errors.contact_email} hint="The chatbot sends people here when it can't answer.">
                  <div className="input-icon">
                    <Icon name="mail" className="sm" />
                    <input {...input('contact_email')} type="email" required maxLength={150} />
                  </div>
                </Field>
              </div>
            </section>

            <section className="card">
              <div className="card-head">
                <div>
                  <h3>Rooms</h3>
                  <p className="xs muted">Each session is held in one room. Capacity is the default seat limit.</p>
                </div>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setRooms([...rooms, newRoom()])}>
                  <Icon name="plus" className="sm" />
                  Add room
                </button>
              </div>
              <div className="card-body stack-sm">
                {rooms.length > 0 && (
                  <div className="room-row head">
                    <span>Room name</span>
                    <span>Capacity</span>
                    <span />
                  </div>
                )}
                {rooms.map((room) => (
                  <div className="room-row" key={room.key}>
                    <input className="input" aria-label="Room name" placeholder="e.g. Main Hall" maxLength={100} value={room.name} onChange={(e) => setRoom(room.key, 'name', e.target.value)} />
                    <input className="input" aria-label="Capacity" type="number" min="1" placeholder="100" value={room.capacity} onChange={(e) => setRoom(room.key, 'capacity', e.target.value)} />
                    <button type="button" className="icon-btn" aria-label={`Remove ${room.name || 'room'}`} onClick={() => setRooms(rooms.filter((r) => r.key !== room.key))}>
                      <Icon name="trash" />
                    </button>
                  </div>
                ))}
                {rooms.length === 0 && <p className="muted small">No rooms yet.</p>}
                <div className="field">
                  <FieldError>{errors.rooms || Object.entries(errors).find(([key]) => key.startsWith('rooms.'))?.[1]}</FieldError>
                </div>
              </div>
            </section>

            <section className="card">
              <div className="card-head">
                <div>
                  <h3>
                    <Icon name="bot" className="sm" /> Extra info for the chatbot
                  </h3>
                  <p className="xs muted">Facts the event assistant can use to answer attendees. Not shown on the page.</p>
                </div>
              </div>
              <div className="card-body">
                <textarea {...input('extra_info')} className="textarea" rows={4} maxLength={1000} aria-label="Extra info for the chatbot" placeholder="Parking, lunch time, Wi-Fi, dress code…" />
                <div className="hint-row">
                  <span className="hint muted xs">Example questions: "Is there parking?", "লাঞ্চ কখন?", "What is the Wi-Fi?"</span>
                  <span className="hint muted xs nowrap">{form.extra_info.length} / 1000</span>
                </div>
              </div>
            </section>
          </div>

          <aside className="stack">
            {event && (
              <div className="card">
                <div className="card-head">
                  <h3>Status</h3>
                </div>
                <div className="card-body status-pick">
                  {STATUS_OPTIONS.map((option) => (
                    <label key={option.value} className={`status-opt ${status === option.value ? 'selected' : ''}`}>
                      <input type="radio" name="status" checked={status === option.value} onChange={() => setStatus(option.value)} />
                      <span>
                        <b>{option.label}</b>
                        <small>{option.text}</small>
                      </span>
                    </label>
                  ))}
                  {status !== event.status && <p className="xs muted">Press "Save changes" to apply.</p>}
                </div>
              </div>
            )}

            <div className="card">
              <div className="card-head">
                <h3>Ready to publish</h3>
                <span className={`badge badge-${ready === checks.length ? 'green' : 'grey'}`}>
                  {ready} / {checks.length}
                </span>
              </div>
              <div className="card-body checklist">
                {checks.map(([label, ok]) => (
                  <div key={label} className={ok ? '' : 'todo'}>
                    <Icon name={ok ? 'check' : 'x'} className="sm" />
                    {label}
                  </div>
                ))}
              </div>
            </div>

            {event && (
              <>
                <div className="card">
                  <div className="card-body stack-sm">
                    <h3>At a glance</h3>
                    {[
                      ['Sessions', event.sessions.length],
                      ['Registrations', event.registration_count],
                      ['Volunteers', event.volunteer_count],
                      ['Deadline', event.registration_deadline ? formatDateTime(event.registration_deadline) : 'None'],
                    ].map(([label, value]) => (
                      <div className="kv" key={label}>
                        <span>{label}</span>
                        <b>{value}</b>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="card danger-zone">
                  <div className="card-body stack-sm">
                    <h3>Delete event</h3>
                    <p className="small muted">
                      {event.registration_count > 0 ? "You can't delete an event that has registrations. Close it instead." : 'This also deletes its rooms and sessions. It cannot be undone.'}
                    </p>
                    <button type="button" className="btn btn-danger-outline btn-sm" disabled={event.registration_count > 0} onClick={() => setDeleting(true)}>
                      <Icon name="trash" className="sm" />
                      Delete event
                    </button>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      </form>

      {deleting && (
        <Modal
          title="Delete this event?"
          subtitle={event.title}
          onClose={() => setDeleting(false)}
          footer={
            <>
              <button type="button" className="btn btn-outline" onClick={() => setDeleting(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" disabled={busy} onClick={remove}>
                Delete event
              </button>
            </>
          }
        >
          <p>The event, its rooms and its sessions will be deleted. This cannot be undone.</p>
        </Modal>
      )}
    </main>
  );
}

export function NewEvent() {
  return <Form />;
}

export default function EditEvent() {
  const { event, reload } = useOwnEvent();
  return <Form event={event} reload={reload} />;
}
