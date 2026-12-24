import type {
  Batch,
  BatchInput,
  Ingredient,
  StockUnit,
} from "@cerita-kopi/api";
import { useState } from "react";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { formatQuantity, readAmount, unitLabels } from "./quantity.ts";
import { RecipeLines } from "./recipe-lines.tsx";
import { onLineMistakes, readLines, type LineField } from "./recipe-values.ts";

type Field = "name" | "unit" | "yield" | LineField;

const units: StockUnit[] = ["porsi", "ml", "g", "pcs"];

type BatchFormProps = {
  /** Leave it out to add a new one. */
  batch?: Batch;
  ingredients: Ingredient[];
  batches: Batch[];
  /** What the button says. */
  submit: string;
  onSubmit: (input: BatchInput) => Promise<void>;
};

export function BatchForm({
  batch,
  ingredients,
  batches,
  submit,
  onSubmit,
}: BatchFormProps) {
  const [unit, setUnit] = useState<StockUnit>(batch?.unit ?? "porsi");

  return (
    <Form<Field>
      onSubmit={(values) => onSubmit(readBatch(values)).catch(onLineMistakes)}
    >
      <TextField
        label="Nama"
        name="name"
        hint="Misalnya Base Kopi Susu Pacar."
        defaultValue={batch?.name}
        maxLength={100}
        autoComplete="off"
        required
      />
      <SelectField
        label="Hasilnya dihitung dalam"
        name="unit"
        value={unit}
        onChange={(event) => setUnit(event.target.value as StockUnit)}
      >
        {units.map((one) => (
          <option key={one} value={one}>
            {unitLabels[one]}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Hasil 1 batch"
        name="yield"
        hint={`Dalam ${unitLabels[unit]}, misalnya 8 kalau 1 batch cukup untuk 8 gelas.`}
        defaultValue={batch && formatQuantity(batch.yield)}
        inputMode="decimal"
        autoComplete="off"
        required
      />
      <RecipeLines
        lines={batch?.lines}
        ingredients={ingredients}
        batches={batches}
        batchId={batch?.id}
      />
      <SubmitButton>{submit}</SubmitButton>
    </Form>
  );
}

function readBatch(values: Record<Field, string>): BatchInput {
  return {
    name: values.name,
    unit: values.unit as StockUnit,
    yield: readAmount("yield", values.yield),
    lines: readLines(values),
  };
}
