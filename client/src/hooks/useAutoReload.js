import { useEffect } from 'react';

/** Reloads regularly while the page is visible, and when the user comes back to it. */
export function useAutoReload(reload, seconds) {
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === 'visible') reload();
    };
    const timer = setInterval(run, seconds * 1000);
    document.addEventListener('visibilitychange', run);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
    };
  }, [reload, seconds]);
}
