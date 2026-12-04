export default function Card({ className = '', children, ...props }) {
  return (
    <div className={`rounded-2xl border border-slate-200/70 bg-white shadow-card ${className}`} {...props}>
      {children}
    </div>
  );
}
