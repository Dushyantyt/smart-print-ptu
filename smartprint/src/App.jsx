import { useEffect } from 'react';
import Header from './components/layout/Header.jsx';
import Footer from './components/layout/Footer.jsx';
import HomePage from './pages/HomePage.jsx';
import PrivacyPage from './pages/PrivacyPage.jsx';
import TermsPage from './pages/TermsPage.jsx';
import { useHashRoute } from './hooks/useHashRoute.js';

const PAGES = {
  privacy: { title: 'Privacy Policy', Component: PrivacyPage },
  terms: { title: 'Terms and Conditions', Component: TermsPage },
};

export default function App() {
  const route = useHashRoute();
  const page = PAGES[route];

  useEffect(() => {
    document.title = page
      ? `${page.title} – SmartPrint`
      : 'SmartPrint – PTU Student Printing Portal';
  }, [page]);

  return (
    <div className="flex min-h-screen flex-col">
      <button
        type="button"
        onClick={() => document.getElementById('main').focus()}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-card"
      >
        Skip to content
      </button>
      <Header />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {/* Home stays mounted so a chosen file survives a visit to the policy pages. */}
        <div hidden={Boolean(page)}>
          <HomePage />
        </div>
        {page && <page.Component />}
      </main>
      <Footer />
    </div>
  );
}
