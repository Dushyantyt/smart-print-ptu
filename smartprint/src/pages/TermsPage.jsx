import LegalPage from './LegalPage.jsx';

const sections = [
  ['Print orders', 'Uploaded documents are checked for page count and size on the server. Final pricing is calculated on the server before payment is initiated.'],
  ['Payments and printing', 'Print jobs are queued for the campus print desk only after Razorpay payment verification succeeds.'],
  ['Acceptable use', 'Only upload documents you have the right to print. Do not use the service for unlawful or prohibited material.'],
  ['Collection and support', 'Collect your printed documents from the campus print counter using your Order ID. For failed jobs or billing queries, contact the support desk listed on the site.'],
];

export default function TermsPage() {
  return <LegalPage title="Terms and Conditions" sections={sections} />;
}
