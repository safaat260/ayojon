import { Link } from 'react-router-dom';

export default function Logo({ to = '/', light = false, className = '' }) {
  return (
    <Link to={to} className={`logo ${light ? 'logo-light' : ''} ${className}`}>
      <span className={`logo-mark ${light ? 'light' : ''}`}>A</span>Ayojon
    </Link>
  );
}
