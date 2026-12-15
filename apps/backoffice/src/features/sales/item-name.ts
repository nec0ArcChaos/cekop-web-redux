/** Tells every variant apart, such as "Latte, Panas". Not all have a name. */
export const itemName = (product: string, variant: string) =>
  variant ? `${product}, ${variant}` : product;
