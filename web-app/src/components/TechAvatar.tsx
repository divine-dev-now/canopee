// Petit avatar rond (initiales + couleur) pour représenter un technicien ou développeur dans les listes.
export function TechAvatar({ name, color, initials }: { name: string; color: string; initials: string }) {
  return (
    <div
      title={name}
      className="flex h-6 w-6 items-center justify-center rounded-lg text-[10px] font-bold text-white"
      style={{ background: color }}
    >
      {initials}
    </div>
  );
}
