export default function LegalPage({ title, sections }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <a href="#home" className="text-sm font-semibold text-brand-700 hover:underline">← Back to home</a>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-brand-900">{title}</h1>
      <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
        Draft placeholder. Have this reviewed and approved before the portal is used by students.
      </p>
      {sections.map(([heading, body]) => (
        <section key={heading} className="mt-7">
          <h2 className="text-lg font-semibold text-slate-900">{heading}</h2>
          <p className="mt-2 leading-7 text-slate-600">{body}</p>
        </section>
      ))}
    </article>
  );
}
