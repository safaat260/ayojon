import { NavLink, Outlet, useOutletContext, useParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import Navbar from './Navbar.jsx';
import { Loading, LoadError, StatusBadge } from './ui.jsx';

export function AppLayout() {
  return (
    <>
      <Navbar />
      <Outlet />
    </>
  );
}

const TABS = [
  { path: 'edit', label: 'Details' },
  { path: 'sessions', label: 'Sessions' },
  { path: 'attendees', label: 'Attendees' },
  { path: 'volunteers', label: 'Volunteers' },
];

/** Loads the event and shows the tabs of the organizer pages. Pages read it with useOwnEvent(). */
export function EventTabsLayout() {
  const { id } = useParams();
  const { data, error, loading, reload } = useFetch(`/events/${id}`);
  const event = data?.event;

  if (loading) return <Loading />;
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!event.is_owner) return <LoadError error={{ code: 'NOT_FOUND', message: 'This is not your event.' }} />;

  return (
    <>
      <div className="subnav">
        <div className="page-container">
          <div className="event-name">
            <span className="mr-2">{event.title}</span>
            <StatusBadge status={event.status} />
          </div>
          <nav className="tabs" aria-label="Event pages">
            {TABS.map((tab) => (
              <NavLink key={tab.path} to={`/organizer/events/${id}/${tab.path}`}>
                {tab.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </div>
      <Outlet context={{ event, reload }} key={event.id} />
    </>
  );
}

/** { event, reload } inside the organizer event pages. */
export const useOwnEvent = () => useOutletContext();
