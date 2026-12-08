// India time helpers. Servers run on UTC, so "today" must be worked out in Asia/Kolkata explicitly.
export const IST_TZ = 'Asia/Kolkata';

/** YYYY-MM-DD for the given moment in India time */
export function istDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
