import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ROLE_HOME, useAuth } from '../context/AuthContext.jsx';
import Icon from './Icon.jsx';
import Logo from './Logo.jsx';

const LINKS = {
  guest: [{ to: '/', label: 'Events', icon: 'search' }],
  attendee: [
    { to: '/', label: 'Events', icon: 'search' },
    { to: '/my/tickets', label: 'My Tickets', icon: 'ticket' },
  ],
  organizer: [
    { to: '/organizer', label: 'Dashboard', icon: 'grid' },
    { to: '/organizer/events/new', label: 'Create Event', icon: 'plus' },
  ],
  volunteer: [{ to: '/volunteer', label: 'My Events', icon: 'cal' }],
};

const initials = (name) =>
  name
    .trim()
    .split(/\s+/)
    .map((word) => [...word][0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

export default function Navbar() {
  const { user, loading, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const close = () => setOpen(false);

  const handleLogout = () => {
    close();
    logout();
    navigate('/login');
  };

  return (
    <header className="topbar">
      <div className="page-container">
        <Logo to={user ? ROLE_HOME[user.role] : '/'} />
        <nav className={`nav ${open ? 'open' : ''}`} aria-label="Main">
          {LINKS[user?.role || 'guest'].map((link) => (
            <NavLink key={link.to} to={link.to} end onClick={close}>
              <Icon name={link.icon} className="sm" />
              {link.label}
            </NavLink>
          ))}
          {!user && (
            <Link to="/login" className="only-mobile" onClick={close}>
              Log in
            </Link>
          )}
        </nav>
        <div className="nav-right">
          {user && (
            <>
              <div className="user-chip">
                <div>
                  <div className="name">{user.name}</div>
                  <div className="role capitalize">{user.role}</div>
                </div>
                <span className="avatar">{initials(user.name)}</span>
              </div>
              <button type="button" className="icon-btn" onClick={handleLogout} aria-label="Log out" title="Log out">
                <Icon name="logout" />
              </button>
            </>
          )}
          {!user && !loading && (
            <>
              <Link className="btn btn-ghost hide-sm" to="/login">
                Log in
              </Link>
              <Link className="btn btn-primary" to="/signup">
                Sign up
              </Link>
            </>
          )}
          <button type="button" className="menu-btn" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>
            <span />
          </button>
        </div>
      </div>
    </header>
  );
}
