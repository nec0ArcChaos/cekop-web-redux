export type Reservation = {
  /** WIB date, for example "2026-12-19". */
  date: string;
  /** WIB time, for example "13:00". */
  time: string;
  name: string;
  /** As the customer wrote it. Only asked for when the gateway takes the request. */
  whatsapp: string;
  delivery: boolean;
  /** Where a delivery goes. Empty for a visit. */
  address: string;
  /** How the customer feels, in their own words. The menu is based on it. */
  story: string;
};
