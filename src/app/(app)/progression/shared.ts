import type { CSSProperties } from "react";
import { dayAsDate } from "@/lib/dates";

/** Titre d'un panneau. */
export const TITLE = "font-display text-[15px] tracking-[3px]";
export const PANEL = "panel flex min-w-0 flex-col p-[18px] sm:p-[22px]";
export const glow = (color: string) => ({ "--glow": color }) as CSSProperties;

const fmt = (options: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" });
  return (ymd: string) => f.format(dayAsDate(ymd)).replace(/^1 /, "1er ");
};
export const longDate = fmt({ day: "numeric", month: "long" });
export const shortDate = fmt({ day: "numeric", month: "short" });
export const monthName = fmt({ month: "long" });
