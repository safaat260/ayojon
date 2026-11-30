import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { readError } from '../../api/http.js';
import Icon from '../../components/Icon.jsx';
import { ROLE_HOME, useAuth } from '../../context/AuthContext.jsx';
import AuthLayout from './AuthLayout.jsx';
import PasswordInput from './PasswordInput.jsx';

const POINTS = [
  { icon: 'briefcase', title: 'Organizer', text: 'Create events, rooms and sessions. Track registrations.' },
  { icon: 'user', title: 'Attendee', text: 'Register, pick sessions and get a QR ticket.' },
  { icon: 'shield', title: 'Volunteer', text: 'Scan tickets and check people in at the door.' },
];

const ROLES = [
  { value: 'organizer', icon: 'briefcase', label: 'Organizer', text: 'I run events' },
  { value: 'attendee', icon: 'user', label: 'Attendee', text: 'I join events' },
  { value: 'volunteer', icon: 'shield', label: 'Volunteer', text: 'I help at check-in' },
];

const STRENGTH = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];

function strengthOf(password) {
  if (password.length < 8) return 0;
  return 1 + [/\d/, /[A-Z]/, /[^A-Za-z0-9]/].filter((rule) => rule.test(password)).length;
}

function FieldError({ children }) {
  if (!children) return null;
  return (
    <span className="err" role="alert">
      <Icon name="alert" className="sm" />
      <span>{children}</span>
    </span>
  );
}

export default function SignUp() {
  const { user, signup } = useAuth();
  const location = useLocation();
  const [form, setForm] = useState({ role: 'attendee', name: '', email: '', phone: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={location.state?.from || ROLE_HOME[user.role]} replace />;

  const set = (field) => (event) => {
    setForm({ ...form, [field]: event.target.value });
    setErrors({ ...errors, [field]: undefined, form: undefined });
  };
  const inputClass = (field) => (errors[field] ? 'is-error' : '');
  const strength = strengthOf(form.password);
  const matches = form.confirm.length > 0 && form.confirm === form.password;

  const submit = async (event) => {
    event.preventDefault();
    if (!matches) {
      setErrors({ confirm: 'Passwords do not match.' });
      return;
    }
    setErrors({});
    setBusy(true);
    const { confirm, ...data } = form;
    try {
      await signup({ ...data, phone: `+880${data.phone}` });
    } catch (err) {
      const { code, message, details } = readError(err);
      if (code === 'EMAIL_TAKEN') setErrors({ email: message });
      else if (code === 'PHONE_TAKEN') setErrors({ phone: message });
      else setErrors(details || { form: message });
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      wide
      heading="One account, three ways to take part."
      text="Choose the role that fits you. You will only see the pages you need."
      points={POINTS}
      footer={<p className="xs opacity-70">Your email and phone number are used only for this platform.</p>}
    >
      <h1>Create your account</h1>
      <p className="muted mt-2">It takes less than a minute.</p>

      {errors.form && (
        <div className="alert alert-error mt-6" role="alert">
          <Icon name="alert" />
          <div>{errors.form}</div>
        </div>
      )}

      <form className="stack mt-6" onSubmit={submit}>
        <div className="field" role="radiogroup" aria-label="I want to join as">
          <label>I want to join as</label>
          <div className="roles">
            {ROLES.map((role) => (
              <button
                key={role.value}
                type="button"
                role="radio"
                aria-checked={form.role === role.value}
                className={`role-opt text-left ${form.role === role.value ? 'selected' : ''}`}
                onClick={() => setForm({ ...form, role: role.value })}
              >
                <div className="role-ico">
                  <Icon name={role.icon} />
                </div>
                <div>
                  <b className="block">{role.label}</b>
                  <span>{role.text}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="form-grid">
          <div className="field full">
            <label htmlFor="name">Full name</label>
            <input id="name" className={`input ${inputClass('name')}`} autoComplete="name" placeholder="Your full name" required value={form.name} onChange={set('name')} />
            <FieldError>{errors.name}</FieldError>
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" className={`input ${inputClass('email')}`} type="email" autoComplete="email" placeholder="you@example.com" required value={form.email} onChange={set('email')} />
            <FieldError>
              {errors.email && (
                <>
                  {errors.email} <Link to="/login">Log in?</Link>
                </>
              )}
            </FieldError>
          </div>
          <div className="field">
            <label htmlFor="phone">Phone</label>
            <div className="phone-input">
              <span className="cc">+880</span>
              <input id="phone" className={`input ${inputClass('phone')}`} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="1712-345678" required value={form.phone} onChange={set('phone')} />
            </div>
            <FieldError>{errors.phone}</FieldError>
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <PasswordInput id="password" className={inputClass('password')} autoComplete="new-password" required value={form.password} onChange={set('password')} />
            <div className="pw-meter" aria-hidden="true">
              {[1, 2, 3, 4].map((level) => (
                <span key={level} className={strength >= level ? 'on' : ''} />
              ))}
            </div>
            {errors.password ? (
              <FieldError>{errors.password}</FieldError>
            ) : (
              <span className="hint">{form.password && `${STRENGTH[strength]} · `}at least 8 characters with a number</span>
            )}
          </div>
          <div className="field">
            <label htmlFor="confirm">Confirm password</label>
            <PasswordInput id="confirm" className={matches ? 'is-ok' : inputClass('confirm')} autoComplete="new-password" required value={form.confirm} onChange={set('confirm')} />
            {matches && <span className="hint">Passwords match</span>}
            <FieldError>{errors.confirm}</FieldError>
          </div>
        </div>

        <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>

      <div className="auth-alt">
        <span>Already have an account?</span> <Link to="/login">Log in</Link>
      </div>
    </AuthLayout>
  );
}
