import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { http, readError } from '../../api/http.js';
import ChatWidget from '../../components/chat/ChatWidget.jsx';
import Icon from '../../components/Icon.jsx';
import { Alert, Empty, Loading, LoadError, Modal } from '../../components/ui.jsx';
import { useAutoReload } from '../../hooks/useAutoReload.js';
import { useFetch } from '../../hooks/useFetch.js';
import { dayNumber, formatDate, formatDateRange, formatDateTime, formatDay, formatTime, monthName, plural } from '../../utils/format.js';

/** Shown to people only. Check-in uses the secret token inside the QR code. */
const ticketCode = (ticket) => `AYJ-${ticket.start_date.slice(0, 4)}-${String(ticket.id).padStart(4, '0')}`;

function statusOf(registration) {
  if (registration.status === 'cancelled') return ['grey', 'Cancelled'];
  if (registration.checked_in_at) return registration.ended ? ['grey', 'Attended'] : ['green', 'Checked in'];
  if (registration.ended) return ['grey', 'Event over'];
  return ['blue', 'Registered'];
}

function StatusLabel({ registration, className = '' }) {
  const [color, label] = statusOf(registration);
  return <span className={`badge badge-${color} ${className}`}>{label}</span>;
}

/** Saves the QR code as a PNG image with the event, the name and the ticket code under it. */
function downloadQr(qrCanvas, ticket) {
  const image = document.createElement('canvas');
  image.width = 720;
  image.height = 860;
  const context = image.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 720, 860);
  context.drawImage(qrCanvas, 40, 20, 640, 640);
  context.textAlign = 'center';
  const write = (text, y, font, color) => {
    context.font = `${font} "Segoe UI", "Nirmala UI", sans-serif`;
    context.fillStyle = color;
    context.fillText(text, 360, y, 660);
  };
  write(ticket.title, 710, '700 32px', '#0F172A');
  write(ticket.attendee.name, 756, '600 28px', '#334155');
  write(`${formatDateRange(ticket.start_date, ticket.end_date)} · ${ticketCode(ticket)}`, 802, '400 24px', '#64748B');
  image.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ticket-${ticketCode(ticket)}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

function CancelModal({ ticket, onClose, onCancelled }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const cancel = async () => {
    setBusy(true);
    setError(null);
    try {
      await http.delete(`/registrations/${ticket.id}`);
      onCancelled();
    } catch (err) {
      setError(readError(err));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Cancel registration?"
      subtitle={ticket.title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Keep my ticket
          </button>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={cancel}>
            {busy ? 'Cancelling…' : 'Cancel registration'}
          </button>
        </>
      }
    >
      {error && <Alert type="error" title={error.message} />}
      <p>Your seats are given to other people and your QR code stops working.</p>
      <p className="muted small">
        {ticket.registration_open ? 'You can register again if seats are still free.' : 'Registration is closed, so you cannot register again.'}
      </p>
    </Modal>
  );
}

function Ticket({ ticket, onCancel }) {
  const qrCanvas = useRef(null);
  const cancelled = ticket.status === 'cancelled';
  const badge = ticket.checked_in_at
    ? ['badge-green on-dark', `Checked in at ${formatTime(ticket.checked_in_at)}`]
    : cancelled
      ? ['badge-grey', 'Cancelled']
      : ['badge-yellow on-dark-badge', ticket.ended ? 'Event over' : 'Not checked in yet'];

  return (
    <section className="ticket">
      <div className="ticket-top">
        <div>
          <div className="xs opacity-80">E-TICKET · {ticketCode(ticket)}</div>
          <h2>{ticket.title}</h2>
          <div className="meta on-dark small mt-2">
            <span>
              <Icon name="cal" className="sm" />
              {formatDateRange(ticket.start_date, ticket.end_date)}
            </span>
            <span>
              <Icon name="pin" className="sm" />
              {ticket.venue}
            </span>
          </div>
        </div>
        <span className={`badge ${badge[0]}`}>{badge[1]}</span>
      </div>
      <div className="ticket-cut" />
      <div className="ticket-body">
        <div className="ticket-qr">
          {ticket.qr_token ? (
            <>
              <div className="qr-box big">
                <QRCodeSVG value={ticket.qr_token} className="qr" title={`QR code of ticket ${ticketCode(ticket)}`} />
              </div>
              <p className="xs muted center mt-2">Turn your screen brightness up when scanning</p>
              <QRCodeCanvas value={ticket.qr_token} size={640} marginSize={4} ref={qrCanvas} className="hidden" />
            </>
          ) : (
            <Empty icon="x" title="This ticket is cancelled">
              The QR code does not work any more.
            </Empty>
          )}
        </div>
        <div className="ticket-info">
          <div className="ti-grid">
            <div>
              <span>Attendee</span>
              <b>{ticket.attendee.name}</b>
            </div>
            <div>
              <span>Email</span>
              <b>{ticket.attendee.email}</b>
            </div>
            <div>
              <span>Ticket code</span>
              <b className="mono">{ticketCode(ticket)}</b>
            </div>
            <div>
              <span>Registered on</span>
              <b>{formatDate(ticket.created_at)}</b>
            </div>
          </div>
          {!cancelled && (
            <>
              <h3 className="mt-4">My sessions</h3>
              <div className="my-sess">
                {ticket.sessions.map((s) => (
                  <div key={s.id}>
                    <span className="d">{formatDay(s.start_time).slice(0, 3)}</span>
                    <span className="t">{formatTime(s.start_time)}</span>
                    <b>{s.title}</b>
                    <em>{s.room_name}</em>
                  </div>
                ))}
              </div>
              {ticket.sessions.length === 0 && <p className="small muted mt-2">The sessions you picked were cancelled by the organizer.</p>}
            </>
          )}
        </div>
      </div>
      <div className="ticket-actions">
        {ticket.qr_token && (
          <button type="button" className="btn btn-primary" onClick={() => downloadQr(qrCanvas.current, ticket)}>
            <Icon name="download" className="sm" />
            Download QR (PNG)
          </button>
        )}
        {ticket.registration_open && (
          <Link className="btn btn-outline" to={`/events/${ticket.event_id}/register`}>
            <Icon name={cancelled ? 'refresh' : 'edit'} className="sm" />
            {cancelled ? 'Register again' : 'Change sessions'}
          </Link>
        )}
        {!cancelled && !ticket.checked_in_at && !ticket.ended && (
          <button type="button" className="btn btn-danger-outline" onClick={onCancel}>
            <Icon name="x" className="sm" />
            Cancel registration
          </button>
        )}
        {!cancelled && !ticket.ended && (
          <span className="xs muted ml-auto">
            {!ticket.registration_open
              ? 'Sessions can no longer be changed'
              : ticket.registration_deadline
                ? `Changes allowed until ${formatDateTime(ticket.registration_deadline)}`
                : 'Changes allowed while registration is open'}
          </span>
        )}
      </div>
    </section>
  );
}

function TicketPanel({ id, onChanged }) {
  const { state } = useLocation();
  const { data, error, loading, reload } = useFetch(`/registrations/${id}`);
  const [cancelling, setCancelling] = useState(false);
  const [justCancelled, setJustCancelled] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  useAutoReload(reload, 20); // shows the check-in soon after the scan

  if (loading) return <Loading />;
  if (error) return <LoadError error={error} onRetry={reload} />;
  const ticket = data.registration;

  const cancelled = () => {
    setCancelling(false);
    setJustCancelled(true);
    reload();
    onChanged();
  };

  return (
    <div className="min-w-0">
      {justCancelled && (
        <Alert type="info" className="mb-4" title="Registration cancelled">
          Your seats are free again.
        </Alert>
      )}
      {!justCancelled && state?.done === 'registered' && (
        <Alert type="ok" className="mb-4" title="Registration confirmed">
          Your ticket for {ticket.title} is ready.{state.emailed && ` A confirmation was sent to ${ticket.attendee.email}.`}
        </Alert>
      )}
      {!justCancelled && state?.done === 'changed' && <Alert type="ok" className="mb-4" title="Your sessions were changed" />}
      <Ticket ticket={ticket} onCancel={() => setCancelling(true)} />
      {cancelling && <CancelModal ticket={ticket} onClose={() => setCancelling(false)} onCancelled={cancelled} />}
      <ChatWidget event={{ id: ticket.event_id, title: ticket.title, contact_email: ticket.contact_email }} open={chatOpen} onOpenChange={setChatOpen} />
    </div>
  );
}

function TicketLink({ registration, active }) {
  const past = registration.ended || registration.status === 'cancelled';
  return (
    <Link
      className={`card reg-item ${active ? 'active' : ''} ${past ? 'past' : ''}`}
      to={`/my/tickets/${registration.id}`}
      aria-current={active ? 'page' : undefined}
    >
      <div className={`ri-date ${past ? 'c4' : `c${(registration.event_id % 3) + 1}`}`}>
        <b>{dayNumber(registration.start_date)}</b>
        <span>{monthName(registration.start_date)}</span>
      </div>
      <div>
        <b>{registration.title}</b>
        <div className="xs muted">
          {formatDateRange(registration.start_date, registration.end_date)} · {plural(registration.session_ids.length, 'session')}
        </div>
        <StatusLabel registration={registration} className="mt-2" />
      </div>
    </Link>
  );
}

export default function MyTickets() {
  const { registrationId } = useParams();
  const { data, error, loading, reload } = useFetch('/me/registrations');

  if (loading) return <Loading />;
  if (error) return <LoadError error={error} onRetry={reload} />;

  const { registrations } = data;
  const current = registrationId ? registrations.find((r) => String(r.id) === registrationId) : registrations[0];

  return (
    <main className="page">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h1>My tickets</h1>
            <p className="muted">Show the QR code at the entrance. One ticket per event.</p>
          </div>
        </div>
        {registrations.length === 0 ? (
          <div className="card">
            <Empty icon="ticket" title="You have no tickets yet">
              <p>Find an event and pick your sessions.</p>
              <Link className="btn btn-primary mt-4" to="/">
                Browse events
              </Link>
            </Empty>
          </div>
        ) : (
          <div className="tickets-layout">
            <aside className="stack-sm">
              {registrations.map((r) => (
                <TicketLink key={r.id} registration={r} active={r.id === current?.id} />
              ))}
            </aside>
            {current ? (
              <TicketPanel key={current.id} id={current.id} onChanged={reload} />
            ) : (
              <LoadError error={{ code: 'NOT_FOUND', message: 'This ticket does not exist.' }} />
            )}
          </div>
        )}
      </div>
    </main>
  );
}
