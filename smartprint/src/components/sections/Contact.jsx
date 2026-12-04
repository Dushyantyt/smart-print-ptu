import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import Card from '../ui/Card.jsx';
import SectionHeading from '../ui/SectionHeading.jsx';
import { CONTACT } from '../../config/site.js';

const items = [
  { Icon: Mail, label: 'Email', value: CONTACT.email },
  { Icon: Phone, label: 'Phone', value: CONTACT.phone },
  { Icon: MapPin, label: 'Print counter', value: CONTACT.location },
  { Icon: Clock, label: 'Hours', value: CONTACT.hours },
];

export default function Contact() {
  return (
    <section id="contact" aria-labelledby="contact-title" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
      <SectionHeading id="contact-title" title="Contact" description="Questions about printing? Details will be published here." />
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(({ Icon, label, value }) => (
          <li key={label}>
            <Card className="h-full p-5">
              <Icon className="text-brand-700" aria-hidden="true" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">{label}</h3>
              <p className="mt-1 text-sm break-words text-slate-500">{value}</p>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
