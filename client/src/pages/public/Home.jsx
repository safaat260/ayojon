import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import { Empty, Loading, LoadError } from '../../components/ui.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { dayNumber, formatDateRange, monthName, plural } from '../../utils/format.js';

const STEPS = [
  { title: 'Pick an event', text: 'Browse the schedule and see how many seats are left in each session.' },
  { title: 'Choose your sessions', text: 'Full sessions and time clashes are blocked, so your plan always works.' },
  { title: 'Show your QR at the door', text: "A volunteer scans your ticket and you're in. Updates come by email." },
];

const SORTS = {
  soonest: (a, b) => a.start_date.localeCompare(b.start_date) || a.id - b.id,
  newest: (a, b) => b.id - a.id,
};

function Hero({ query, onSearch }) {
  const [text, setText] = useState(query);
  const submit = (event) => {
    event.preventDefault();
    onSearch(text.trim());
  };
  return (
    <section className="hero">
      <div className="page-container hero-grid">
        <div>
          <span className="pill">
            <Icon name="sparkle" className="sm" />
            For academic, business and community events
          </span>
          <h1 className="hero-title">
            Find a conference.
            <br />
            Register in minutes.
          </h1>
          <p className="hero-sub">Pick the sessions you want, get a QR ticket, and walk in. No forms, no long queues at the door.</p>
          <form className="hero-search" onSubmit={submit} role="search">
            <div className="input-icon">
              <Icon name="search" className="sm" />
              <input
                className="input"
                type="search"
                aria-label="Search events"
                placeholder="Search events, topics or venues"
                maxLength={100}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </div>
            <button className="btn btn-primary btn-lg" type="submit">
              Search
            </button>
          </form>
          <div className="hero-points">
            {['Seat-limited sessions', 'QR check-in', 'Help in English & বাংলা'].map((point) => (
              <span key={point}>
                <Icon name="check" className="sm" />
                {point}
              </span>
            ))}
          </div>
        </div>
        <div className="hero-art hide-sm" aria-hidden="true">
          <div className="ticket-float">
            <div className="tf-top">
              <div className="xs opacity-80">Sample ticket</div>
              <b>Your name</b>
            </div>
            <div className="tf-body">
              <div className="qr-box">
                <QRCodeSVG value="AYOJON-SAMPLE-TICKET" className="qr" />
              </div>
              <div className="tf-meta">
                <div>
                  <span>Date</span>
                  <b>12–13 Dec</b>
                </div>
                <div>
                  <span>Sessions</span>
                  <b>5</b>
                </div>
                <div>
                  <span>Ticket</span>
                  <b>0147</b>
                </div>
              </div>
            </div>
          </div>
          <div className="float-chip c-a">
            <Icon name="check" className="sm" />
            Seat confirmed
          </div>
          <div className="float-chip c-b">
            <Icon name="chat" className="sm" />
            “ভেন্যু কোথায়?”
          </div>
        </div>
      </div>
    </section>
  );
}

function EventCard({ event }) {
  return (
    <article className="card event-card">
      <div className={`ev-cover c${(event.id % 3) + 1}`}>
        <div className="date-block">
          <b>{dayNumber(event.start_date)}</b>
          <span>{monthName(event.start_date)}</span>
        </div>
        {!event.registration_open && <span className="badge badge-yellow cover-badge">Registration closed</span>}
      </div>
      <div className="card-body">
        <h3>{event.title}</h3>
        <div className="meta mt-2 small">
          <span>
            <Icon name="cal" className="sm" />
            {formatDateRange(event.start_date, event.end_date)}
          </span>
          <span>
            <Icon name="pin" className="sm" />
            {event.venue}
          </span>
        </div>
        {event.description && <p className="small muted mt-2 clamp">{event.description}</p>}
        <div className="tags">
          <span>{plural(event.session_count, 'session')}</span>
        </div>
      </div>
      <div className="card-foot">
        <Link className={`btn btn-block ${event.registration_open ? 'btn-primary' : 'btn-outline'}`} to={`/events/${event.id}`} aria-label={`View ${event.title}`}>
          View details
          <Icon name="right" className="sm" />
        </Link>
      </div>
    </article>
  );
}

export default function Home() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') || '';
  const [sort, setSort] = useState('soonest');
  const { data, error, loading, reload } = useFetch(`/events?q=${encodeURIComponent(query)}`);
  const events = data ? [...data.events].sort(SORTS[sort]) : [];
  const open = events.filter((event) => event.registration_open).length;

  const search = (text) => {
    setParams(text ? { q: text } : {});
    document.getElementById('events').scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      <Hero key={query} query={query} onSearch={search} />
      <main className="page">
        <div className="page-container">
          <div className="row-between wrap mb-4 scroll-mt-20" id="events">
            <div>
              <h2>{query ? `Results for “${query}”` : 'Upcoming events'}</h2>
              <p className="muted small">
                {data && `${plural(open, 'event')} open for registration`}
                {query && (
                  <>
                    {' · '}
                    <Link to="/">Show all events</Link>
                  </>
                )}
              </p>
            </div>
            {events.length > 1 && (
              <select className="select" style={{ width: 'auto' }} aria-label="Sort events" value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="soonest">Soonest first</option>
                <option value="newest">Newest</option>
              </select>
            )}
          </div>

          {loading && <Loading />}
          {error && <LoadError error={error} onRetry={reload} />}
          {data && events.length === 0 && (
            <div className="card">
              {query ? (
                <Empty icon="search" title="No events found">
                  Try another word, or <Link to="/">see all events</Link>.
                </Empty>
              ) : (
                <Empty icon="cal" title="No upcoming events yet">
                  Please check again later.
                </Empty>
              )}
            </div>
          )}
          <div className="layout-grid grid-3">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>

          <section className="how mt-6">
            <h2>How it works</h2>
            <div className="layout-grid grid-3 mt-4">
              {STEPS.map((step, index) => (
                <div className="how-step" key={step.title}>
                  <span className="how-n">{index + 1}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p className="small muted">{step.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
      <footer className="footer">
        <div className="page-container">
          <span>© 2026 Ayojon · Conference planning and registration</span>
          <span>Questions about an event? Ask the event assistant on its page.</span>
        </div>
      </footer>
    </>
  );
}
