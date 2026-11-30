import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function OrganizerDashboard() {
  return (
    <PagePlaceholder
      title="Organizer Dashboard"
      summary="All your events with registration and check-in numbers."
      todo={[
        'Summary cards',
        'Event cards with status and quick links',
        'Seats used per session',
      ]}
      api={[
        'GET /organizer/events',
      ]}
    />
  );
}
