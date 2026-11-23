export type ScenarioDay = { weekday: number; minutes: number; exception: boolean; rent: number };
export type Sample = { weekday: number; start: number; duration: number };
export type Scenario = {
  weekday: number;
  mode: "price" | "add" | "remove" | "hours";
  start: number;
  end: number;
  pricePercent: number;
};

export function simulate(days: ScenarioDay[], samples: Sample[], perHour: number, choice: Scenario) {
  const length = choice.end - choice.start;
  if (
    (choice.mode === "hours" || choice.mode === "add") &&
    (!Number.isFinite(length) || length <= 0 || choice.start < 0 || choice.end > 1440)
  )
    return null;
  const affected = days.filter(
    (d) =>
      choice.mode !== "price" &&
      !d.exception &&
      d.weekday === choice.weekday &&
      (choice.mode === "add" ? d.minutes === 0 : d.minutes > 0)
  );
  const fullMinutes = days.reduce((sum, d) => sum + d.minutes, 0);
  const minuteChange = affected.reduce(
    (sum, d) => sum + (choice.mode === "remove" ? 0 : length) - d.minutes,
    0
  );
  const rentChange = affected.reduce(
    (sum, d) => sum + (choice.mode === "add" ? d.rent : choice.mode === "remove" ? -d.rent : 0),
    0
  );
  const multiplier = 1 + choice.pricePercent / 100;
  const ceiling = Math.round(((perHour * (fullMinutes + minuteChange)) / 60) * multiplier);
  const ref = samples.filter((s) => s.weekday === choice.weekday);
  const fit = ref.filter((s) => s.start >= choice.start && s.start + s.duration <= choice.end);
  const retained = ref.length && choice.mode === "hours" ? Math.round((100 * fit.length) / ref.length) : null;
  return {
    affected: affected.length,
    minuteChange,
    rentChange,
    ceiling,
    delta: ceiling - Math.round((perHour * fullMinutes) / 60),
    retained,
  };
}
