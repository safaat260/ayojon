import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function EventForm() {
  return (
    <PagePlaceholder
      title="Create / Edit Event"
      summary="Event details, rooms and extra information for the chatbot."
      todo={[
        'Event details form',
        'Rooms list with capacity',
        'Save as draft and publish',
      ]}
      api={[
        'POST /events',
        'PUT /events/:id',
        'PATCH /events/:id/status',
        'POST /events/:id/rooms',
      ]}
    />
  );
}
