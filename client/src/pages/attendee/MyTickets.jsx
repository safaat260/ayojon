import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function MyTickets() {
  return (
    <PagePlaceholder
      title="My Tickets"
      summary="Your registrations and QR tickets."
      todo={[
        'List of registrations',
        'QR ticket with download',
        'Change sessions and cancel',
      ]}
      api={[
        'GET /me/registrations',
        'GET /registrations/:id',
        'DELETE /registrations/:id',
      ]}
    />
  );
}
