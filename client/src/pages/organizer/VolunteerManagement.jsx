import { useState } from 'react';
import { http, readError } from '../../api/http.js';
import Icon from '../../components/Icon.jsx';
import { useOwnEvent } from '../../components/Layout.jsx';
import { Alert, Empty, FieldError, Loading, LoadError, Modal } from '../../components/ui.jsx';
import { useAutoReload } from '../../hooks/useAutoReload.js';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDay, formatTime, initials, plural, today } from '../../utils/format.js';

const STEPS = [
  <>The volunteer signs up and picks the <b>Volunteer</b> role.</>,
  <>You add their email here.</>,
  <>The event appears on their dashboard, and they can start scanning.</>,
  <>Removing a volunteer stops their access right away. Their past check-ins stay saved.</>,
];

const timeText = (value) => (value.startsWith(today()) ? formatTime(value) : formatDay(value));

function AddForm({ eventId, onAdded }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const address = email.trim();
      await http.post(`/events/${eventId}/volunteers`, { email: address });
      setEmail('');
      onAdded(address);
    } catch (err) {
      const problem = readError(err);
      setError(problem.details?.email || problem.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card-body stack" onSubmit={submit}>
      <div className="field">
        <label htmlFor="volunteer-email">Volunteer's email</label>
        <div className="input-icon">
          <Icon name="mail" className="sm" />
          <input
            id="volunteer-email"
            className={`input ${error ? 'is-error' : ''}`}
            type="email"
            autoComplete="off"
            placeholder="name@example.com"
            required
            maxLength={150}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
          />
        </div>
        {error ? <FieldError>{error}</FieldError> : <span className="hint">The person must already have an Ayojon account with the Volunteer role.</span>}
      </div>
      <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
        <Icon name="userplus" className="sm" />
        {busy ? 'Adding…' : 'Add volunteer'}
      </button>
    </form>
  );
}

function RemoveModal({ eventId, volunteer, onClose, onRemoved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await http.delete(`/events/${eventId}/volunteers/${volunteer.id}`);
      onRemoved(volunteer);
    } catch (err) {
      setError(readError(err));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Remove ${volunteer.name}?`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Keep
          </button>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={remove}>
            {busy ? 'Removing…' : 'Remove'}
          </button>
        </>
      }
    >
      {error && <Alert type="error" title={error.message} />}
      <p>
        Access to check-in stops right away.
        {volunteer.check_ins > 0 && ` The ${plural(volunteer.check_ins, 'check-in')} they made stay saved.`}
      </p>
    </Modal>
  );
}

export default function VolunteerManagement() {
  const { event, reload: reloadEvent } = useOwnEvent();
  const { data, error, loading, reload } = useFetch(`/events/${event.id}/volunteers`);
  const [removing, setRemoving] = useState(null);
  const [notice, setNotice] = useState('');
  useAutoReload(reload, 30);

  if (loading) return <Loading />;
  if (error) return <LoadError error={error} onRetry={reload} />;

  const { volunteers } = data;
  const total = volunteers.reduce((sum, v) => sum + v.check_ins, 0);
  const changed = (text) => {
    setNotice(text);
    setRemoving(null);
    reload();
    reloadEvent(); // the event also has a volunteer count
  };

  return (
    <main className="page">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h1>Volunteers</h1>
            <p className="muted">Volunteers you add here can scan tickets and check people in for this event only.</p>
          </div>
        </div>
        {notice && <Alert type="ok" className="mb-4" title={notice} />}

        <div className="layout-side">
          <section className="card">
            <div className="card-head">
              <h3>
                Assigned volunteers <span className="muted">({volunteers.length})</span>
              </h3>
              <span className="xs muted">{plural(total, 'check-in')}</span>
            </div>
            {volunteers.length === 0 ? (
              <Empty icon="users" title="No volunteers yet">
                Add the first one with their email.
              </Empty>
            ) : (
              <div className="vol-list">
                {volunteers.map((v) => (
                  <div className="vol-row" key={v.id}>
                    <div className="person">
                      <span className="avatar">{initials(v.name)}</span>
                      <div className="min-w-0">
                        <b>{v.name}</b>
                        <span className="wrap-anywhere">{v.email}</span>
                      </div>
                    </div>
                    <div className="vr-stat">
                      <b>{v.check_ins}</b>
                      <span>check-ins</span>
                    </div>
                    <div className="vr-stat">
                      <b>{v.last_check_in ? timeText(v.last_check_in) : '–'}</b>
                      <span>last active</span>
                    </div>
                    <span className={`badge ${v.active ? 'badge-green' : 'badge-grey'}`}>{v.active ? 'Active now' : v.last_check_in ? 'Idle' : 'Not started'}</span>
                    <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => setRemoving(v)} aria-label={`Remove ${v.name}`}>
                      <Icon name="x" className="sm" />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside className="stack">
            <section className="card">
              <div className="card-head">
                <h3>Add a volunteer</h3>
              </div>
              <AddForm eventId={event.id} onAdded={(email) => changed(`${email} can now check people in`)} />
            </section>
            <section className="card">
              <div className="card-head">
                <h3>How it works</h3>
              </div>
              <div className="card-body steps-v">
                {STEPS.map((step, index) => (
                  <div key={index}>
                    <span>{index + 1}</span>
                    <p className="small">{step}</p>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </div>
      {removing && (
        <RemoveModal eventId={event.id} volunteer={removing} onClose={() => setRemoving(null)} onRemoved={(v) => changed(`${v.name} was removed`)} />
      )}
    </main>
  );
}
