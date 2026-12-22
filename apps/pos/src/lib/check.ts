/**
 * Reads data that the app did not make itself, such as a backup file, into its
 * own types. Anything that does not fit is refused with where it was found.
 */
export type Reader<T> = (value: unknown, path: string) => T;

export class Unfit extends Error {
  constructor(path: string) {
    super(`${path} tidak sesuai`);
    this.name = "Unfit";
  }
}

export const text: Reader<string> = (value, path) => {
  if (typeof value !== "string") throw new Unfit(path);
  return value;
};

export const whole: Reader<number> = (value, path) => {
  if (!Number.isSafeInteger(value) || (value as number) < 0)
    throw new Unfit(path);
  return value as number;
};

export const flag: Reader<boolean> = (value, path) => {
  if (typeof value !== "boolean") throw new Unfit(path);
  return value;
};

/** A moment that JSON keeps as text, such as "2026-12-21T07:02:00.000Z". */
export const moment: Reader<Date> = (value, path) => {
  const date = new Date(text(value, path));
  if (Number.isNaN(date.getTime())) throw new Unfit(path);
  return date;
};

export const oneOf =
  <T extends string>(...options: T[]): Reader<T> =>
  (value, path) => {
    if (!options.includes(value as T)) throw new Unfit(path);
    return value as T;
  };

export const optional =
  <T>(read: Reader<T>): Reader<T | undefined> =>
  (value, path) =>
    value === undefined || value === null ? undefined : read(value, path);

export const list =
  <T>(read: Reader<T>): Reader<T[]> =>
  (value, path) => {
    if (!Array.isArray(value)) throw new Unfit(path);
    return value.map((item, i) => read(item, `${path}[${i}]`));
  };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Fields that are not in the shape are left out. */
export const shape =
  <T extends object>(fields: { [K in keyof T]-?: Reader<T[K]> }): Reader<T> =>
  (value, path) => {
    if (!isObject(value)) throw new Unfit(path);
    const read: Record<string, unknown> = {};
    for (const [key, field] of Object.entries(fields)) {
      const item = (field as Reader<unknown>)(value[key], `${path}.${key}`);
      if (item !== undefined) read[key] = item;
    }
    return read as T;
  };

/** For a type with several shapes, told apart by one field. */
export const byKind =
  <T extends object>(
    field: string,
    shapes: Record<string, Reader<T>>,
  ): Reader<T> =>
  (value, path) => {
    const kind = isObject(value) ? value[field] : undefined;
    const read = typeof kind === "string" ? shapes[kind] : undefined;
    if (!read) throw new Unfit(`${path}.${field}`);
    return read(value, path);
  };
