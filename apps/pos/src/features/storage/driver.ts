/** A value that SQLite keeps as it is. */
export type Value = string | number | null;

/**
 * What the storage needs of a SQLite database. The app uses the Capacitor
 * plugin and the tests use node:sqlite, so both run the same SQL.
 */
export type Driver = {
  /** For a statement without values or results, such as CREATE TABLE. */
  execute(sql: string): Promise<void>;
  run(sql: string, values?: Value[]): Promise<void>;
  all<Row extends object>(sql: string, values?: Value[]): Promise<Row[]>;
  begin(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
};
