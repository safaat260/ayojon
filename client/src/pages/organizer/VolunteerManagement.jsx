import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function VolunteerManagement() {
  return (
    <PagePlaceholder
      title="Volunteer Management"
      summary="Choose who can check people in for this event."
      todo={[
        'List of assigned volunteers',
        'Add a volunteer by email',
        'Remove a volunteer',
      ]}
      api={[
        'GET /events/:id/volunteers',
        'POST /events/:id/volunteers',
        'DELETE /events/:id/volunteers/:userId',
      ]}
    />
  );
}
