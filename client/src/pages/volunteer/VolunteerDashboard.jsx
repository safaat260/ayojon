import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function VolunteerDashboard() {
  return (
    <PagePlaceholder
      title="Volunteer Dashboard"
      summary="The events you are assigned to."
      todo={[
        "Today's event with check-in counter",
        'Other assigned events',
        'Check-in tips',
      ]}
      api={[
        'GET /volunteer/events',
      ]}
    />
  );
}
