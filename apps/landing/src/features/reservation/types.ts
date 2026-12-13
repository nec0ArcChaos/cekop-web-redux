export type Reservation = {
  /** WIB date, for example "2026-12-19". */
  date: string;
  /** WIB time, for example "13:00". */
  time: string;
  name: string;
  /** How the customer feels, in their own words. The menu is based on it. */
  mood: string;
};
