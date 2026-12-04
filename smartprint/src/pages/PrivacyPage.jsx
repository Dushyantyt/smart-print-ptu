import LegalPage from './LegalPage.jsx';

const sections = [
  ['Your documents', 'Uploaded PDFs are validated on the SmartPrint server, held temporarily only to process your print job on the campus print desk, and deleted automatically after completion or retention expiry.'],
  ['Payments', 'Online payments are processed securely through Razorpay. SmartPrint stores only the order and payment reference IDs needed to verify payment and track print status.'],
  ['Data access', 'Print desk operators receive only the queued print job needed to print and confirm paper output. Do not upload sensitive documents you do not wish to print on campus.'],
];

export default function PrivacyPage() {
  return <LegalPage title="Privacy Policy" sections={sections} />;
}
