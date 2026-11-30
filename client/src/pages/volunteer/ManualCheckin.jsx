import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function ManualCheckin() {
  return (
    <PagePlaceholder
      title="Manual Check-in"
      summary="Search for an attendee when a QR code cannot be scanned."
      todo={[
        'Search by name, email or phone',
        'Check in button',
        'Already checked-in badge',
      ]}
      api={[
        'GET /events/:id/checkin/search',
        'POST /registrations/:id/checkin',
      ]}
    />
  );
}
