/** Télécharge exactement la liste affichée, avec ses filtres. */
export function ExportLinks({ params }: { params: Record<string, string> }) {
  const link = (format: string) => `/gestion/formations/export?${new URLSearchParams({ format, ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)) })}`;
  return <span><a className="btn btn-outline btn-sm" href={link("xlsx")} download>Exporter en Excel</a> <a className="btn btn-outline btn-sm" href={link("csv")} download>Exporter en CSV</a></span>;
}
