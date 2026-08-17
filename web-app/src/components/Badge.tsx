// Étiquette colorée réutilisable pour afficher un statut (ex. "Validé", "En cours").
export function StatusBadge({ label, bg, color }: { label: string; bg: string; color: string }) {
  return (
    <span className="rounded-lg px-2.5 py-[5px] text-[11.5px] font-bold" style={{ background: bg, color }}>
      {label}
    </span>
  );
}

export function PrioText({ label, color, prefix }: { label: string; color: string; prefix?: string }) {
  return (
    <span className="text-[11.5px] font-bold" style={{ color }}>
      {prefix ? `${prefix} ${label}` : label}
    </span>
  );
}
