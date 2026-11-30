import Icon from '../Icon.jsx';

export default function CounterPill({ stats }) {
  return (
    <div className="counter-pill">
      <Icon name="users" className="sm" />
      <span>
        <b>{stats?.checkedIn ?? '–'}</b> / {stats?.registered ?? '–'} checked in
      </span>
    </div>
  );
}
