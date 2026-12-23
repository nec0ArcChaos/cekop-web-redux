// A row keeps its value as JSON. JSON has no dates, so a date is written as
// { "$date": "2026-12-23T02:00:00.000Z" } and read back as a Date.

export function encode(value: unknown): string {
  return JSON.stringify(
    value,
    // toJSON has already made the date a string, but this[key] is the date.
    function (this: Record<string, unknown>, key, item: unknown) {
      const original = this[key];
      return original instanceof Date
        ? { $date: original.toISOString() }
        : item;
    },
  );
}

export function decode<Result>(text: string): Result {
  return JSON.parse(text, (_key, item: unknown) =>
    isDate(item) ? new Date(item.$date) : item,
  ) as Result;
}

const isDate = (item: unknown): item is { $date: string } =>
  typeof item === "object" &&
  item !== null &&
  Object.keys(item).length === 1 &&
  typeof (item as { $date?: unknown }).$date === "string";
