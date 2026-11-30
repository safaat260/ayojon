import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function AttendeeList() {
  return (
    <PagePlaceholder
      title="Attendee List & Export"
      summary="Everyone registered for this event."
      todo={[
        'Summary cards',
        'Search and filters',
        'CSV export of attendees and schedule',
      ]}
      api={[
        'GET /events/:id/attendees',
        'GET /events/:id/export/attendees.csv',
        'GET /events/:id/export/schedule.csv',
      ]}
    />
  );
}
