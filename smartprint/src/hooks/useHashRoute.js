import { useEffect, useState } from 'react';

/** "#/privacy" is a page; "#pricing" is a section on the home page. */
export function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash);

  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  const page = hash.startsWith('#/') ? hash.slice(2) : 'home';

  useEffect(() => {
    if (page !== 'home') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else if (hash.length > 1) {
      // Needed when coming back from another page: the section was hidden until now.
      document.getElementById(hash.slice(1))?.scrollIntoView();
    }
  }, [hash, page]);

  return page;
}
