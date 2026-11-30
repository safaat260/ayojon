import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { readError } from '../../api/http.js';
import Icon from '../../components/Icon.jsx';
import { ROLE_HOME, useAuth } from '../../context/AuthContext.jsx';
import AuthLayout from './AuthLayout.jsx';
import PasswordInput from './PasswordInput.jsx';

const POINTS = [
  { icon: 'users', title: 'Seat-limited sessions', text: 'No overbooking, no time clashes.' },
  { icon: 'qr', title: 'QR check-in', text: 'Volunteers scan tickets at the door in seconds.' },
  { icon: 'chat', title: 'Event assistant', text: 'Answers common questions in English and বাংলা.' },
];

export default function Login() {
  const { user, login } = useAuth();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '', remember: true });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // already logged in, or just logged in: go back to the page they wanted
  if (user) return <Navigate to={location.state?.from || ROLE_HOME[user.role]} replace />;

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(form);
    } catch (err) {
      setError(readError(err));
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      heading="Run your whole conference from one place."
      text="Sessions, seat limits, QR tickets and check-in for organizers, attendees and volunteers."
      points={POINTS}
      footer={
        <div className="auth-ticket">
          <div className="qr-mini">
            <QRCodeSVG value="AYOJON-SAMPLE-TICKET" className="qr" />
          </div>
          <div>
            <div className="xs opacity-75">Smart Computing Conference 2026</div>
            <b>Sample ticket</b>
            <div className="xs opacity-75">Sat 12 Dec · Main Hall · 09:00 AM</div>
          </div>
        </div>
      }
    >
      <h1>Welcome back</h1>
      <p className="muted mt-2">Log in to manage your events, tickets and check-ins.</p>

      {error && (
        <div className="alert alert-error mt-6" role="alert">
          <Icon name="alert" />
          <div>
            <b>{error.message}</b>
            {error.code === 'INVALID_LOGIN' && 'Please check your details and try again.'}
          </div>
        </div>
      )}

      <form className="stack mt-6" onSubmit={submit}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <div className="input-icon">
            <Icon name="mail" className="sm" />
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <PasswordInput
            icon
            id="password"
            autoComplete="current-password"
            placeholder="Your password"
            required
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </div>
        <label className="check">
          <input type="checkbox" checked={form.remember} onChange={(e) => setForm({ ...form, remember: e.target.checked })} />
          Keep me logged in
        </label>
        <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>

      <div className="auth-alt">
        <span>New to Ayojon?</span>{' '}
        <Link to="/signup" state={location.state}>
          Create an account
        </Link>
      </div>
      <div className="role-note">
        <Icon name="info" className="sm" />
        <span>
          After login you go to your own home page: organizers to the dashboard, attendees to their tickets, volunteers to their
          check-in events.
        </span>
      </div>
    </AuthLayout>
  );
}
