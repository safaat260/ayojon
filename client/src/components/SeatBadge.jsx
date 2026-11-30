import { percent } from '../utils/format.js';

/** Green, yellow when almost full, red when full. */
export default function SeatBadge({ session, short = false }) {
  const { seats_left: left, seat_limit: limit } = session;
  if (left <= 0) return <span className="badge badge-red">Full</span>;
  const color = percent(limit - left, limit) >= 80 ? 'yellow' : 'green';
  return (
    <span className={`badge badge-${color}`}>
      {left} {short ? '' : left === 1 ? 'seat ' : 'seats '}left
    </span>
  );
}
