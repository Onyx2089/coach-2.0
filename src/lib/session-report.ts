import "server-only";
import { and, asc, eq, gt, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { requireViewer } from "./auth";
import { addDays, parisDay, weekStartOf } from "./dates";
import { getFeeling } from "./feeling";
import type { KmSplit, Streams } from "./garmin/details";
import { getPlan } from "./plan";
import { isTest } from "./training/cycle";
import { sessionName, sessionSize } from "./training/labels";
import { isIntervals } from "./training/pace";
import { reportOf, type SessionReport } from "./training/session-report";
import type { ZoneTimes } from "./training/zones";
import { getZones, sessionTarget, ZONES_DAYS } from "./zones";

const DAY_MS = 86400000;
/** Footings précédents comparés, et nombre minimal pour que la comparaison ait un sens. */
const COMPARED = 10;
const MIN_COMPARED = 3;
/** Écart de distance maximal pour une « sortie semblable ». */
const SIMILAR = 0.15;

const hourFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/Paris" });

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const toNum = (x: string | null) => (x === null ? null : num(Number(x)));
const median = (values: (number | null)[]) => {
  const known = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  return known.length >= MIN_COMPARED ? known[Math.floor(known.length / 2)] : null;
};
const isEasy = (r: { type: string; name: string | null }) =>
  (r.type === "footing" || r.type === "sortie_longue") && !isIntervals(r.name);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
const sumS = (list: { durationS: number }[]) => list.reduce((a, b) => a + b.durationS, 0);

/** Compte rendu d'une séance par des règles fixes, calculé à la lecture : rien n'est enregistré. */
export async function getSessionReport(id: number): Promise<SessionReport | null> {
  await requireViewer();
  const now = new Date();
  const [r] = await db.select().from(activities).where(eq(activities.id, id));
  if (!r) return null;
  const [zones, plan, feeling, rows, later] = await Promise.all([
    getZones(),
    getPlan(),
    getFeeling(id),
    db
      .select({
        id: activities.id,
        startedAt: activities.startedAt,
        type: activities.type,
        name: activities.name,
        distanceM: activities.distanceM,
        durationS: activities.durationS,
        pace: activities.avgPaceSPerKm,
        hr: activities.avgHr,
        cadence: activities.avgCadence,
        stride: sql<string | null>`${activities.raw}->>'avgStrideLength'`,
        load: sql<string | null>`${activities.raw}->>'activityTrainingLoad'`,
      })
      .from(activities)
      .where(
        and(
          lte(activities.startedAt, r.startedAt),
          gte(activities.startedAt, new Date(r.startedAt.getTime() - ZONES_DAYS * DAY_MS)),
        ),
      )
      .orderBy(asc(activities.startedAt)),
    db.select({ id: activities.id }).from(activities).where(gt(activities.startedAt, r.startedAt)).limit(1),
  ]);

  // Du plus récent au plus ancien, sans la séance elle-même.
  const before = rows
    .filter((b) => b.id !== id)
    .map((b) => ({ ...b, date: parisDay(b.startedAt).ymd }))
    .reverse();
  const { ymd: date } = parisDay(r.startedAt);
  const weekStart = weekStartOf(r.startedAt);
  const raw = (r.raw ?? {}) as Record<string, unknown>;
  const s = r.streams as Partial<Streams> | null;

  const paced = before.filter((b) => b.pace && b.hr && b.distanceM >= 1500);
  const usual = paced.filter((b) => b.type === "footing" && isEasy(b)).slice(0, COMPARED);
  const similar = paced.find(
    (b) => (r.type === "course" ? b.type === "course" : isEasy(b)) && Math.abs(b.distanceM / r.distanceM - 1) <= SIMILAR,
  );
  const inWeek = before.filter((b) => b.date >= weekStart);
  const last7 = before.filter((b) => b.date > addDays(date, -7));
  const prior = before.filter((b) => b.date <= addDays(date, -7) && b.date > addDays(date, -35));
  const last30 = before.filter((b) => b.date > addDays(date, -30));

  const weeks = plan ? [...plan.weeks, ...plan.recovery] : [];
  const planned = weeks.flatMap((w) => w.sessions).find((x) => x.run?.id === id);
  const planWeek = weeks.find((w) => w.start === weekStart);
  // Garmin ajuste les zones au fil du temps : celles d'aujourd'hui ne valent pas pour une vieille séance.
  const recent = now.getTime() - r.startedAt.getTime() <= ZONES_DAYS * DAY_MS;
  const next = later.length === 0 ? plan?.next : null;
  const target = next && sessionTarget(zones, next);
  const [elapsed, moving] = [num(raw.elapsedDuration), num(raw.movingDuration)];

  return reportOf({
    run: {
      type: r.type,
      intervals: isIntervals(r.name) || isTest(planned?.description),
      hour: Number(hourFmt.format(r.startedAt)),
      distanceM: r.distanceM,
      durationS: r.durationS,
      stoppedS: elapsed && moving ? Math.max(0, elapsed - moving) : 0,
      paceSPerKm: r.avgPaceSPerKm,
      avgHr: r.avgHr,
      maxHr: r.maxHr,
      elevationGainM: r.elevationGainM,
      cadence: r.avgCadence,
      strideCm: num(raw.avgStrideLength),
      aerobicEffect: num(raw.aerobicTrainingEffect),
      anaerobicEffect: num(raw.anaerobicTrainingEffect),
      load: num(raw.activityTrainingLoad),
      calories: num(raw.calories),
      waterMl: num(raw.waterEstimated),
      zones: r.hrZones as ZoneTimes | null,
      curves: s?.d && s.t && s.v && s.hr ? { d: s.d, t: s.t, hr: s.hr, v: s.v, el: s.el ?? s.d.map(() => null) } : null,
      splits: (Array.isArray(r.splits) ? (r.splits as KmSplit[]) : [])
        .filter((k) => k.distanceM > 0)
        .map((k) => ({ ...k, paceSPerKm: k.durationS / (k.distanceM / 1000) })),
    },
    limits: recent ? zones.limits : [],
    maxHr: zones.maxHr,
    easyPace: recent ? zones.easyPace : null,
    planned: planned ? { name: sessionName({ ...planned, race: null }), durationS: planned.targetDurationS, distanceM: planned.targetDistanceM } : null,
    usual:
      usual.length >= MIN_COMPARED
        ? {
            paceSPerKm: median(usual.map((b) => b.pace))!,
            hr: median(usual.map((b) => b.hr))!,
            count: usual.length,
            cadence: median(usual.map((b) => b.cadence)),
            strideCm: median(usual.map((b) => toNum(b.stride))),
            load: median(usual.map((b) => toNum(b.load))),
          }
        : null,
    similar: similar ? { date: similar.date, distanceM: similar.distanceM, paceSPerKm: similar.pace!, hr: similar.hr! } : null,
    previous: before[0] ? { days: daysBetween(before[0].date, date), type: before[0].type, durationS: before[0].durationS } : null,
    week: { runs: inWeek.length + 1, doneS: sumS(inWeek) + r.durationS, plannedS: planWeek?.plannedS || null },
    volume: { lastS: sumS(last7) + r.durationS, usualS: sumS(prior) / 4 },
    longestS: Math.max(0, ...last30.map((b) => b.durationS)),
    mainRace: zones.race && { name: zones.race.name, distanceM: zones.race.distanceM },
    feeling,
    next: next
      ? {
          date: next.date,
          type: next.type,
          name: sessionName({ ...next, race: null }),
          size: sessionSize(next.targetDurationS, next.targetDistanceM),
          bpm: target?.bpm ?? null,
          pace: target?.pace ?? null,
        }
      : null,
  });
}
