import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';

export default function NotFound() {
  return (
    <main className="page">
      <div className="empty">
        <div className="ico">
          <Icon name="search" />
        </div>
        <b>Page not found</b>
        <p>The page you are looking for does not exist.</p>
        <Link className="btn btn-primary mt-4" to="/">
          Go to the home page
        </Link>
      </div>
    </main>
  );
}
