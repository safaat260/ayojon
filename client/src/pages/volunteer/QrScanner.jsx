import PagePlaceholder from '../../components/PagePlaceholder.jsx';

export default function QrScanner() {
  return (
    <PagePlaceholder
      title="QR Scanner & Check-in Result"
      summary="Scan a ticket and see the result."
      todo={[
        'Camera scanner',
        'Green, yellow and red results',
        'Recent scans',
      ]}
      api={[
        'POST /events/:id/checkin',
        'GET /events/:id/checkin/stats',
      ]}
    />
  );
}
