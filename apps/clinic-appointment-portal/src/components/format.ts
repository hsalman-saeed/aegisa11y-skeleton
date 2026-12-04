/** Date and time wording for the clinic portal. Dates are fixed demo dates, formatted in UTC. */

const toDate = (isoDate: string): Date => {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
};

export const formatDayShort = (isoDate: string): string =>
  toDate(isoDate).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export const formatDayLong = (isoDate: string): string =>
  toDate(isoDate).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** "Thursday 14 January 2027 at 10:00" from "2027-01-14T10:00". */
export const formatSlotStart = (start: string): string => {
  const date = toDate(start.slice(0, 10)).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return `${date} at ${start.slice(11, 16)}`;
};

/** Local clock time "HH:MM" for an epoch time, used for "held until". */
export const formatClock = (epochMs: number): string => {
  const d = new Date(epochMs);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
