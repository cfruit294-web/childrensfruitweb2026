export function SectionTitle({ label, title, children }: { label: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="h-title">
      <p className="h-label">{label}</p>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  );
}
