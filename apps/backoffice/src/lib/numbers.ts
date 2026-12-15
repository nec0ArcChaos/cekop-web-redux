const number = new Intl.NumberFormat("id-ID");
const compact = new Intl.NumberFormat("id-ID", { notation: "compact" });

/** "1.024" */
export const formatNumber = (amount: number) => number.format(amount);

/** "1,5 jt", for where there is little room */
export const formatCompact = (amount: number) => compact.format(amount);

export const sum = (amounts: number[]) =>
  amounts.reduce((total, amount) => total + amount, 0);
