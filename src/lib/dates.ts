/** Hotel days are plain "YYYY-MM-DD" strings; moments in time are ISO strings. */
const DAY = 864e5;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const utc = (d: string) => Date.parse(d + "T00:00:00Z");

export const isDay = (v: unknown): v is string =>
  typeof v === "string" && /^(19|20)\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(utc(v)) &&
  new Date(utc(v)).toISOString().startsWith(v);
export const addDays = (d: string, n: number) => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY);
/** 0 is Sunday */
export const weekday = (d: string) => new Date(utc(d)).getUTCDay();
export const monthName = (i: number) => MONTHS[i];

export function dayIn(timeZone: string, at: Date | string = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date(at)).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}`;
}

/** 28 Dec 26 */
export const showDay = (d: string | null) =>
  d ? `${d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(2, 4)}` : "";
/** 28 Dec */
export const shortDay = (d: string) => `${d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;

export function hourIn(timeZone: string, at: string) {
  return +new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(new Date(at));
}
/** 28 Dec 26 3:44 PM */
export function showTime(at: string, timeZone: string) {
  const t = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit", hour12: true })
    .format(new Date(at)).replace(/\s/g, " ");
  return `${showDay(dayIn(timeZone, at))} ${t}`;
}
