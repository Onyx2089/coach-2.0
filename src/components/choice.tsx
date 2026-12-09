import type { ReactNode } from "react";

/** Choix unique sous forme de cases (boutons radio). À utiliser dans un composant client. */
export function Choice({
  legend,
  name,
  value,
  onChange,
  options,
  error,
  columns = "sm:grid-cols-2",
}: {
  legend: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; hint?: string }[];
  error?: ReactNode;
  columns?: string;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold tracking-[2px] text-ink-soft">{legend}</legend>
      <div className={`grid grid-cols-1 gap-2 ${columns}`}>
        {options.map((o) => (
          <label key={o.value} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="peer sr-only"
            />
            <span className="block h-full border border-line px-3.5 py-2.5 peer-checked:border-cyan peer-checked:bg-cyan/15 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan hover:border-cyan">
              <span className="block text-[17px] font-bold">{o.label}</span>
              {o.hint && <span className="block text-[15px] text-ink-soft">{o.hint}</span>}
            </span>
          </label>
        ))}
      </div>
      {error}
    </fieldset>
  );
}
