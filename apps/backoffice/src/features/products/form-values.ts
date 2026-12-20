import type { ProductInput, VariantInput } from "@cerita-kopi/api";
import { readRupiah } from "@cerita-kopi/ui/money.ts";

/**
 * The name of a field about one of the variants. The server uses the same names
 * to point out a mistake.
 */
export const variantField = (row: number, field: "id" | "name" | "price") =>
  `variants[${row}].${field}` as const;

export type ProductField =
  "name" | "categoryId" | ReturnType<typeof variantField>;

/** Every variant has an id, which is empty for a new one. */
export function readProduct(
  values: Partial<Record<ProductField, string>>,
): ProductInput {
  const variants: VariantInput[] = [];
  for (let row = 0; variantField(row, "id") in values; row++) {
    const price = values[variantField(row, "price")];
    variants.push({
      id: Number(values[variantField(row, "id")]) || undefined,
      name: values[variantField(row, "name")] ?? "",
      price: price === undefined ? undefined : readRupiah(price),
    });
  }
  const { name = "", categoryId } = values;
  return { name, categoryId: Number(categoryId), variants };
}
