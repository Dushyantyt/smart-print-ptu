export default function SectionHeading({ id, title, description }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <h2 id={id} className="text-2xl font-bold tracking-tight text-brand-900 sm:text-3xl">
        {title}
      </h2>
      {description && <p className="mt-3 leading-7 text-slate-600">{description}</p>}
    </div>
  );
}
