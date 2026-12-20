/** When the sessions are, as set in the back office. */
export type Schedule = {
  /** 0 is Sunday and 6 is Saturday. */
  weekdays: readonly number[];
  /** When the sessions start, in WIB, for example "19:00". */
  times: readonly string[];
  /** How long a session lasts. */
  hours: number;
};

const dayNames = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

// The week starts on Monday in Indonesia.
const fromMonday = (day: number) => (day + 6) % 7;

/** "a dan b", or "a, b, dan c". */
function listOf(items: readonly string[], word: "dan" | "atau"): string {
  if (items.length <= 2) return items.join(` ${word} `);
  return `${items.slice(0, -1).join(", ")}, ${word} ${items.at(-1)}`;
}

/** "tiap Jumat dan Sabtu", or "tiap hari". */
export function describeDays(weekdays: readonly number[]): string {
  if (weekdays.length === dayNames.length) return "tiap hari";
  const days = [...weekdays]
    .sort((a, b) => fromMonday(a) - fromMonday(b))
    .map((day) => dayNames[day]);
  return `tiap ${listOf(days, "dan")}`;
}

/** "19.00–22.00 atau 23.00–02.00" */
export function describeTimes(times: readonly string[], hours: number): string {
  const sessions = [...times]
    .sort()
    .map((time) => `${dotted(time)}–${dotted(endOf(time, hours))}`);
  return listOf(sessions, "atau");
}

// Sessions may go on past midnight.
function endOf(time: string, hours: number): string {
  const [hour, minute] = time.split(":");
  const end = (Number(hour) + hours) % 24;
  return `${String(end).padStart(2, "0")}:${minute}`;
}

const dotted = (time: string) => time.replace(":", ".");
