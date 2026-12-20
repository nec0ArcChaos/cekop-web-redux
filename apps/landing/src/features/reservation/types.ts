/** What a customer fills in. The café gives the session, in the order that requests arrive. */
export type Reservation = {
  name: string;
  /** As the customer wrote it. */
  whatsapp: string;
  /** Where the bartender goes. */
  address: string;
  /** How the customer feels, in their own words. The menu is based on it. */
  story: string;
};
