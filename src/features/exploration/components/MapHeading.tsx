export function MapHeading({
  label,
  name,
  detail,
}: {
  label: string;
  name: string;
  detail: string;
}) {
  return (
    <header className="mb-2 flex items-end justify-between gap-2">
      <h3 className="shrink-0 text-xl tracking-wider xl:text-2xl">
        <span className="block text-[11px] tracking-widest text-phosphor-dim">{label}</span>
        <span aria-live="polite">{name}</span>
      </h3>
      <span className="pb-1 text-right text-[11px] tracking-wider text-phosphor-dim">{detail}</span>
    </header>
  );
}
