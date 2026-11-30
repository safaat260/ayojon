import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function EventDetails() {
  return (
    <PagePlaceholder
      title="Event Details & Schedule"
      summary="Event information and schedule with seats left."
      todo={[
        'Event banner and facts',
        'Schedule by day',
        'Register button and chatbot',
      ]}
      api={[
        'GET /events/:id',
      ]}
    />
  );
}
