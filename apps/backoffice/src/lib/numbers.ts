const number = new Intl.NumberFormat("id-ID");

/** "1.024" */
export const formatNumber = (amount: number) => number.format(amount);

export const sum = (amounts: number[]) =>
  amounts.reduce((total, amount) => total + amount, 0);
