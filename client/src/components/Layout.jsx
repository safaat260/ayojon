import { NavLink, Outlet, useParams } from 'react-router-dom';
import Navbar from './Navbar.jsx';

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

/** Tabs shared by the organizer pages of one event. */
export function EventTabsLayout() {
  const { id } = useParams();
  return (
    <>
      <div className="subnav">
        <div className="page-container">
          <nav className="tabs" aria-label="Event pages">
            {TABS.map((tab) => (
              <NavLink key={tab.path} to={`/organizer/events/${id}/${tab.path}`}>
                {tab.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </div>
      <Outlet />
    </>
  );
}
