import { useCallback, useEffect, useState } from 'react';
import { http, readError } from '../api/http.js';

/** const { data, error, loading, reload } = useFetch('/events'). Pass null to skip. */
export function useFetch(path) {
  const [state, setState] = useState({ path: null, data: null, error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    http
      .get(path, { signal: controller.signal })
      .then(({ data }) => setState({ path, data, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        // a failed reload keeps what is already on the screen
        setState((last) => (last.path === path && last.data ? last : { path, data: null, error: readError(error) }));
      });
    return () => controller.abort();
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const current = state.path === path ? state : { data: null, error: null };
  return { data: current.data, error: current.error, loading: Boolean(path) && !current.data && !current.error, reload };
}
