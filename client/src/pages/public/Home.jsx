import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function Home() {
  return (
    <PagePlaceholder
      title="Upcoming events"
      summary="Find a conference and register in minutes."
      todo={[
        'Hero with search',
        'Published event cards',
        'How it works',
      ]}
      api={[
        'GET /events',
      ]}
    />
  );
}
