import { ApiError, type RecipeLineInput } from "@cerita-kopi/api";
import { Refusal } from "@cerita-kopi/ui/refusal.ts";
import { readAmount } from "./quantity.ts";

/**
 * The name of a field about one line. One field chooses an ingredient or a
 * batch, with values such as "ingredient-3" and "batch-5".
 */
export const lineField = (row: number, field: "item" | "quantity") =>
  `lines[${row}].${field}` as const;

export type LineField = ReturnType<typeof lineField>;

export const choiceOf = (line: { ingredientId?: number; batchId?: number }) =>
  line.batchId ? `batch-${line.batchId}` : `ingredient-${line.ingredientId}`;

/** Every line has a choice, which the form makes sure of. */
export function readLines(
  values: Partial<Record<LineField, string>>,
): RecipeLineInput[] {
  const lines: RecipeLineInput[] = [];
  for (let row = 0; lineField(row, "item") in values; row++) {
    const [kind, id] = (values[lineField(row, "item")] ?? "").split("-");
    const quantity = values[lineField(row, "quantity")];
    lines.push({
      ingredientId: kind === "ingredient" ? Number(id) : undefined,
      batchId: kind === "batch" ? Number(id) : undefined,
      quantity: readAmount(lineField(row, "quantity"), quantity),
    });
  }
  return lines;
}

/** The server points at the id it refuses, the form has one field for both. */
export function onLineMistakes(error: unknown): never {
  if (!(error instanceof ApiError)) throw error;
  const fields = Object.entries(error.fields).map(([name, message]) => [
    name.replace(/\.(ingredientId|batchId)$/, ".item"),
    message,
  ]);
  throw new Refusal(error.message, Object.fromEntries(fields), {
    cause: error,
  });
}
