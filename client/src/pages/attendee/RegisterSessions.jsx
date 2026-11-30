import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function RegisterSessions() {
  return (
    <PagePlaceholder
      title="Registration & Session Picker"
      summary="Choose the sessions you want to attend."
      todo={[
        'Sessions with seats left',
        'Full and clashing sessions are disabled',
        'Summary and confirm',
      ]}
      api={[
        'POST /events/:id/register',
        'PUT /registrations/:id/sessions',
      ]}
    />
  );
}
