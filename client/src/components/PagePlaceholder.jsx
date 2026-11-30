import Icon from './Icon.jsx';

/** Temporary content for a page that is not built yet. Replace it when you build the page. */
export default function PagePlaceholder({ title, summary, todo, api }) {
  return (
    <main className="page">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h1>{title}</h1>
            <p className="muted">{summary}</p>
          </div>
          <span className="badge badge-yellow">In development</span>
        </div>
        <div className="layout-side">
          <section className="card">
            <div className="card-head">
              <h3>To build</h3>
            </div>
            <ul className="card-body stack-sm">
              {todo.map((item) => (
                <li key={item} className="row small">
                  <Icon name="chevr" className="sm" />
                  {item}
                </li>
              ))}
            </ul>
          </section>
          <section className="card">
            <div className="card-head">
              <h3>API</h3>
            </div>
            <ul className="card-body stack-sm mono">
              {api.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
