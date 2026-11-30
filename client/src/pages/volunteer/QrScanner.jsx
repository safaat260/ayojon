import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { http, readError } from '../../api/http.js';
import CounterPill from '../../components/checkin/CounterPill.jsx';
import Icon from '../../components/Icon.jsx';
import { Loading, LoadError } from '../../components/ui.jsx';
import { useAssignedEvent } from '../../hooks/useAssignedEvent.js';
import { readQrFromFile, useQrCamera } from '../../hooks/useQrCamera.js';
import { formatDateRange, formatDay, formatTime, initials, now, today } from '../../utils/format.js';

const CAMERA = 'qr-camera';
const FILE_READER = 'qr-file-reader';

const LOOK = {
  ok: { icon: 'check', title: 'Checked in', text: 'Let the attendee in', dot: 'green' },
  warn: { icon: 'alert', title: 'Already checked in', text: 'This ticket has been used', dot: 'yellow' },
  bad: { icon: 'x', title: 'Invalid ticket', text: 'Do not let in with this code', dot: 'red' },
  error: { icon: 'alert', title: 'Not checked in', text: 'The ticket could not be checked', dot: 'grey' },
};

/** Turns the answer of the server into what the volunteer sees. */
function toResult(error) {
  if (error.code === 'ALREADY_CHECKED_IN') return { type: 'warn', ticket: error.details.ticket };
  if (error.code === 'WRONG_EVENT') return { type: 'bad', reason: error.message, event: error.details.event };
  if (error.code === 'INVALID_TICKET' || error.code === 'VALIDATION_ERROR') return { type: 'bad', reason: error.message };
  return { type: 'error', reason: error.message };
}

const timeText = (value) => (value.startsWith(today()) ? formatTime(value) : `${formatDay(value)}, ${formatTime(value)}`);
const byText = (ticket) => (ticket.by_me ? 'by you' : ticket.checked_in_by ? `by ${ticket.checked_in_by}` : '');

function Sessions({ sessions }) {
  const todays = sessions.filter((s) => s.start_time.startsWith(today()));
  const list = todays.length ? todays : sessions;
  if (!list.length) return null;
  return (
    <div className="res-sess">
      <span>{todays.length ? "Today's sessions" : 'Sessions'}</span>
      {list.map((s) => (
        <div key={s.id}>
          {!todays.length && `${formatDay(s.start_time)} `}
          {formatTime(s.start_time)} · {s.title} <em>{s.room_name}</em>
        </div>
      ))}
    </div>
  );
}

function Result({ result, event, onNext, onRetry }) {
  const look = LOOK[result.type];
  const { ticket } = result;
  const manual = `/volunteer/events/${event.id}/checkin-list`;
  return (
    <div className={`result ${result.type === 'error' ? 'warn' : result.type}`} role="alert">
      <div className="res-head">
        <span className="res-ico">
          <Icon name={look.icon} />
        </span>
        <div>
          <h2>{look.title}</h2>
          <p>{look.text}</p>
        </div>
      </div>
      <div className="res-body">
        {ticket && (
          <>
            <div className="person big">
              <span className="avatar lg">{initials(ticket.attendee.name)}</span>
              <div className="min-w-0">
                <b>{ticket.attendee.name}</b>
                <span className="wrap-anywhere">{ticket.attendee.email}</span>
              </div>
            </div>
            <div className="kv">
              <span>Ticket</span>
              <b className="mono">{ticket.code}</b>
            </div>
            <div className="kv">
              <span>{result.type === 'ok' ? 'Checked in' : 'First check-in'}</span>
              <b>
                {timeText(ticket.checked_in_at)} {byText(ticket)}
              </b>
            </div>
          </>
        )}
        {result.type === 'ok' && <Sessions sessions={ticket.sessions} />}
        {result.type === 'warn' && (
          <p className="small">Don't let the same ticket in twice. If this looks wrong, send the attendee to the help desk.</p>
        )}
        {result.reason && (
          <div className="kv">
            <span>Reason</span>
            <b>{result.reason}</b>
          </div>
        )}
        {result.event && (
          <div className="kv">
            <span>Ticket event</span>
            <b>{result.event}</b>
          </div>
        )}
        {result.type === 'bad' && (
          <p className="small">
            Ask the attendee to open the ticket for <b>{event.title}</b>, or search them in Manual check-in.
          </p>
        )}
      </div>
      {result.type === 'ok' && (
        <button type="button" className="btn btn-success btn-lg btn-block" onClick={onNext}>
          Scan next
          <Icon name="right" className="sm" />
        </button>
      )}
      {result.type === 'warn' && (
        <button type="button" className="btn btn-outline btn-lg btn-block" onClick={onNext}>
          Scan next
          <Icon name="right" className="sm" />
        </button>
      )}
      {result.type === 'bad' && (
        <div className="row">
          <Link className="btn btn-outline btn-lg flex-1" to={manual}>
            Manual check-in
          </Link>
          <button type="button" className="btn btn-primary btn-lg flex-1" onClick={onNext}>
            Scan next
          </button>
        </div>
      )}
      {result.type === 'error' && (
        <div className="row">
          <button type="button" className="btn btn-outline btn-lg flex-1" onClick={onNext}>
            Scan next
          </button>
          <button type="button" className="btn btn-primary btn-lg flex-1" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

function Scanner({ event, stats, reloadStats }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState([]);
  const locked = useRef(false); // no new scan while a result is on the screen
  const lastCode = useRef('');
  const resultBox = useRef(null);
  const top = useRef(null);

  const show = (next) => {
    setResult(next);
    navigator.vibrate?.(next.type === 'ok' ? 80 : [80, 60, 80]);
    const name = next.ticket?.attendee.name || (next.type === 'error' ? 'No answer' : 'Unknown code');
    const label = next.event ? 'Different event' : LOOK[next.type].title;
    setRecent((list) => [{ key: Date.now(), dot: LOOK[next.type].dot, name, label, time: formatTime(now()) }, ...list].slice(0, 6));
    reloadStats();
  };

  const check = async (code) => {
    locked.current = true;
    lastCode.current = code;
    setBusy(true);
    try {
      const { data } = await http.post(`/events/${event.id}/checkin`, { qrToken: code });
      show({ type: 'ok', ticket: data.ticket });
    } catch (error) {
      show(toResult(readError(error)));
    } finally {
      setBusy(false);
    }
  };

  const camera = useQrCamera(CAMERA, (code) => {
    if (!locked.current) check(code);
  });

  const next = () => {
    locked.current = false;
    setResult(null);
    top.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const readPicture = async (change) => {
    const [file] = change.target.files;
    change.target.value = '';
    if (!file || locked.current) return;
    locked.current = true;
    const code = await readQrFromFile(file, FILE_READER);
    if (code) check(code);
    else show({ type: 'bad', reason: 'No QR code was found in this picture.' });
  };

  useEffect(() => {
    if (result) resultBox.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [result]);

  return (
    <main className="page">
      <div className="page-container">
        <div className="crumb">
          <Link to="/volunteer">My events</Link> / {event.title} / Scan
        </div>
        <div className="page-head">
          <div>
            <h1>Scan tickets</h1>
            <p className="muted">
              {formatDateRange(event.start_date, event.end_date)} · {event.venue}
            </p>
          </div>
          <div className="row wrap">
            <CounterPill stats={stats} />
            <Link className="btn btn-outline" to={`/volunteer/events/${event.id}/checkin-list`}>
              <Icon name="search" className="sm" />
              Manual check-in
            </Link>
          </div>
        </div>

        <div className="scan-layout">
          <section className="card scan-card" ref={top}>
            <div className="viewfinder">
              <div className="vf-feed" />
              <div id={CAMERA} className="vf-camera" />
              {camera.status === 'on' && (
                <div className="vf-frame" aria-hidden="true">
                  <span className="c tl" />
                  <span className="c tr" />
                  <span className="c bl" />
                  <span className="c br" />
                  {!result && <div className="vf-line" />}
                </div>
              )}
              {camera.status === 'error' && (
                <div className="vf-message" role="alert">
                  <Icon name="camera" className="lg" />
                  <b>{camera.message}</b>
                  <span>You can also scan a picture, or use Manual check-in.</span>
                  <button type="button" className="btn btn-outline btn-sm" onClick={camera.retry}>
                    <Icon name="refresh" className="sm" />
                    Try again
                  </button>
                </div>
              )}
              {camera.status !== 'error' && (
                <div className="vf-hint">
                  <Icon name="camera" className="sm" />
                  {camera.status === 'starting'
                    ? 'Starting the camera…'
                    : busy
                      ? 'Checking…'
                      : result
                        ? 'Press “Scan next” to continue'
                        : "Point the camera at the attendee's QR code"}
                </div>
              )}
            </div>
            <div className="scan-controls">
              {camera.switchCamera && (
                <button type="button" className="btn btn-outline btn-sm" onClick={camera.switchCamera}>
                  <Icon name="swap" className="sm" />
                  Switch camera
                </button>
              )}
              {camera.torch !== null && (
                <button type="button" className="btn btn-outline btn-sm" aria-pressed={camera.torch} onClick={camera.toggleTorch}>
                  <Icon name="flash" className="sm" />
                  {camera.torch ? 'Torch off' : 'Torch'}
                </button>
              )}
              <label className="btn btn-outline btn-sm">
                <Icon name="file" className="sm" />
                Scan a picture
                <input type="file" accept="image/*" className="sr-only" onChange={readPicture} />
              </label>
              <div id={FILE_READER} className="hidden" />
            </div>
          </section>

          <section className="stack" ref={resultBox}>
            {result ? (
              <Result result={result} event={event} onNext={next} onRetry={() => check(lastCode.current)} />
            ) : (
              <div className="card">
                <div className="empty">
                  <div className="ico">
                    <Icon name="qr" />
                  </div>
                  <b>{busy ? 'Checking the ticket…' : 'Ready to scan'}</b>
                  The result appears here.
                </div>
              </div>
            )}
            <div className="card">
              <div className="card-head">
                <h3>Recent scans</h3>
                <span className="xs muted">by you, since you opened this page</span>
              </div>
              {recent.length === 0 ? (
                <p className="card-body small muted">Nothing scanned yet.</p>
              ) : (
                <div className="recent">
                  {recent.map((scan) => (
                    <div key={scan.key}>
                      <span className={`tip-dot ${scan.dot}`} />
                      <b>{scan.name}</b>
                      <em>{scan.label}</em>
                      <time>{scan.time}</time>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

export default function QrScanner() {
  const { event, error, loading, reload, stats, reloadStats } = useAssignedEvent();
  if (loading) return <Loading />;
  if (error) return <LoadError error={error} onRetry={reload} />;
  return <Scanner key={event.id} event={event} stats={stats} reloadStats={reloadStats} />;
}
