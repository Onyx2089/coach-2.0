/** Choix unique sous forme d'étiquettes courtes (boutons radio). À utiliser dans un composant client. */
export function Chips<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold tracking-[2px] text-ink-soft uppercase">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={o.key} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={o.key}
              checked={o.key === value}
              onChange={() => onChange(o.key)}
              className="peer sr-only"
            />
            <span className="flex min-h-11 items-center border border-line px-3.5 font-bold peer-checked:border-cyan peer-checked:bg-cyan peer-checked:text-night peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan hover:border-cyan">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
