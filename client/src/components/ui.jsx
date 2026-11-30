/* Small shared parts of the design system. */
import { useEffect, useRef } from 'react';
import { percent } from '../utils/format.js';
import Icon from './Icon.jsx';

const ALERT_ICONS = { error: 'alert', warn: 'alert', ok: 'check', info: 'info' };

export function Alert({ type = 'info', icon, title, children, className = '' }) {
  return (
    <div className={`alert alert-${type} ${className}`} role={type === 'error' ? 'alert' : 'status'}>
      <Icon name={icon || ALERT_ICONS[type]} />
      <div>
        {title && <b>{title}</b>}
        {children}
      </div>
    </div>
  );
}

export function FieldError({ children }) {
  if (!children) return null;
  return (
    <span className="err" role="alert">
      <Icon name="alert" className="sm" />
      <span>{children}</span>
    </span>
  );
}

const STATUS = { draft: ['grey', 'Draft'], published: ['blue', 'Published'], closed: ['grey no-dot', 'Closed'] };

export function StatusBadge({ status }) {
  const [color, label] = STATUS[status];
  return <span className={`badge badge-${color}`}>{label}</span>;
}

/** Blue, yellow when almost full, red when full. */
export function SeatBar({ taken, limit, className = '' }) {
  const used = percent(taken, limit);
  const color = taken >= limit ? 'red' : used >= 80 ? 'yellow' : '';
  return (
    <div className={`progress ${color} ${className}`}>
      <span style={{ width: `${used}%` }} />
    </div>
  );
}

export function Empty({ icon = 'info', title, children }) {
  return (
    <div className="empty">
      <div className="ico">
        <Icon name={icon} />
      </div>
      <b>{title}</b>
      {children}
    </div>
  );
}

export function Loading() {
  return (
    <p className="empty" role="status">
      Loading…
    </p>
  );
}

export function LoadError({ error, onRetry }) {
  return (
    <Empty icon="alert" title={error.message}>
      {onRetry && error.code !== 'NOT_FOUND' && (
        <button type="button" className="btn btn-outline mt-4" onClick={onRetry}>
          <Icon name="refresh" className="sm" />
          Try again
        </button>
      )}
    </Empty>
  );
}

export function Modal({ title, subtitle, onClose, footer, children }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const previous = document.activeElement;
    ref.current.focus();
    const onKey = (event) => event.key === 'Escape' && close.current();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal max-h-[calc(100dvh-32px)] overflow-y-auto" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="xs muted">{subtitle}</p>}
          </div>
          <button type="button" className="x-btn" onClick={onClose} aria-label="Close">
            <Icon name="x" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-foot">{footer}</div>
      </div>
    </div>
  );
}
