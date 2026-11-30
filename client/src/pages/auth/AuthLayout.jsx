import Icon from '../../components/Icon.jsx';
import Logo from '../../components/Logo.jsx';

export default function AuthLayout({ heading, text, points, footer, wide = false, children }) {
  return (
    <div className="auth">
      <aside className="auth-side">
        <Logo light />
        <div className="auth-pitch">
          <h2>{heading}</h2>
          <p>{text}</p>
          <ul className="auth-points">
            {points.map((point) => (
              <li key={point.title}>
                <Icon name={point.icon} />
                <span>
                  <b>{point.title}</b>
                  {point.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
        {footer}
      </aside>
      <main className="auth-main">
        <div className={`auth-card ${wide ? 'wide' : ''}`}>
          <Logo className="only-mobile-flex" />
          {children}
        </div>
      </main>
    </div>
  );
}
