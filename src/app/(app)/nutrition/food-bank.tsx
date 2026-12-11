"use client";

import { useState } from "react";
import { FOODS, type Food, type FoodMoment } from "@/lib/training/foods";

const MOMENTS: { key: FoodMoment; label: string }[] = [
  { key: "avant", label: "Avant" },
  { key: "pendant", label: "Pendant" },
  { key: "apres", label: "Après" },
];
const ALL: Food[] = Object.values(FOODS);
/** Sans accents ni majuscules : « pate » trouve « Pâtes ». */
const plain = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").replace(/œ/gi, "oe").toLowerCase();

export function FoodBank() {
  const [search, setSearch] = useState("");
  const [moment, setMoment] = useState<FoodMoment | null>(null);
  const foods = ALL.filter((f) => plain(f.name).includes(plain(search.trim())) && (!moment || f.when.includes(moment)));

  return (
    <>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1.5">
          <label htmlFor="aliment" className="text-sm font-bold tracking-[2px] text-ink-soft uppercase">
            Chercher un aliment
          </label>
          <input
            id="aliment"
            type="search"
            autoComplete="off"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-11 w-full border border-line bg-night px-3 text-[17px] text-ink [color-scheme:dark] focus:border-violet-light focus:outline-none"
          />
        </div>
        <div role="group" aria-label="Moment" className="flex flex-wrap gap-2">
          {MOMENTS.map((m) => {
            const on = m.key === moment;
            return (
              <button
                key={m.key}
                type="button"
                aria-pressed={on}
                onClick={() => setMoment(on ? null : m.key)}
                className={`min-h-11 cursor-pointer border px-3.5 font-bold ${
                  on ? "border-violet-light bg-violet-light text-night" : "border-line hover:border-violet-light"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>
      <p role="status" className="text-[15px] text-ink-soft">
        {foods.length === 0 ? "Aucun aliment trouvé." : `${foods.length} aliment${foods.length > 1 ? "s" : ""}, par portion`}
      </p>
      {foods.length > 0 && (
        <table className="w-full text-left">
          <thead>
            <tr className="align-bottom text-sm text-ink-soft">
              <th scope="col" className="pb-1.5 font-semibold">
                Aliment
              </th>
              <th scope="col" className="pb-1.5 pl-2 text-right font-semibold">
                Glucides
              </th>
              <th scope="col" className="pb-1.5 pl-2 text-right font-semibold">
                Protéines
              </th>
              <th scope="col" className="pb-1.5 pl-6 font-semibold max-sm:hidden">
                Quand
              </th>
            </tr>
          </thead>
          <tbody>
            {foods.map((f) => (
              <tr key={f.name} className="border-t border-line">
                <th scope="row" className="py-2 leading-tight font-bold">
                  {f.name}
                  <span className="block text-[15px] font-medium text-ink-soft">{f.portion}</span>
                </th>
                <td className="py-2 pl-2 text-right font-bold whitespace-nowrap">{f.carbs} g</td>
                <td className="py-2 pl-2 text-right whitespace-nowrap text-ink-soft">{f.protein} g</td>
                <td className="py-2 pl-6 text-ink-soft max-sm:hidden">
                  {MOMENTS.filter((m) => f.when.includes(m.key))
                    .map((m) => m.label)
                    .join(", ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
