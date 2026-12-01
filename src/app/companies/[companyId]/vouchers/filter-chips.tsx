import Link from "next/link";

const chipClass =
  "inline-flex items-center gap-1 rounded-full border px-3 py-2 text-sm leading-5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";
const chipActive = "border-primary bg-primary text-primary-foreground font-medium";
const chipIdle = "bg-card text-foreground hover:bg-muted";

/** A row of links that filter a list by one value (the current one carries `aria-current="page"`). */
export function FilterChips({
  label,
  options,
  current,
}: {
  label: string;
  options: { label: string; href: string; value: string | null }[];
  current: string | null;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      {options.map((o) => {
        const active = o.value === current;
        return (
          <Link
            key={o.label}
            href={o.href}
            aria-current={active ? "page" : undefined}
            className={`${chipClass} ${active ? chipActive : chipIdle}`}
          >
            {o.label}
          </Link>
        );
      })}
    </nav>
  );
}
