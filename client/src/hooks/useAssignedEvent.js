import { useParams } from 'react-router-dom';
import { useAutoReload } from './useAutoReload.js';
import { useFetch } from './useFetch.js';

/** The event of a volunteer page, with a counter that stays up to date. */
export function useAssignedEvent() {
  const { id } = useParams();
  const list = useFetch('/volunteer/events');
  const stats = useFetch(`/events/${id}/checkin/stats`);
  useAutoReload(stats.reload, 15);

  const event = list.data?.events.find((e) => String(e.id) === id);
  const error =
    list.error || (list.data && !event ? { code: 'NOT_FOUND', message: 'You are not assigned to this event.' } : null);
  return { id, event, error, loading: list.loading, reload: list.reload, stats: stats.data, reloadStats: stats.reload };
}
