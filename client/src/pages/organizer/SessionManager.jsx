import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function SessionManager() {
  return (
    <PagePlaceholder
      title="Session Manager"
      summary="Add, edit and delete the sessions of this event."
      todo={[
        'Sessions grouped by day',
        'Add / edit form with room and time checks',
        'Email warning before changes',
      ]}
      api={[
        'POST /events/:id/sessions',
        'PUT /sessions/:id',
        'DELETE /sessions/:id',
      ]}
    />
  );
}
