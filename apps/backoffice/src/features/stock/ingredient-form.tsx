import type { Ingredient, IngredientInput, StockUnit } from "@cerita-kopi/api";
import { useState } from "react";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { SelectField } from "@cerita-kopi/ui/select-field.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { formatQuantity, readAmount, unitLabels } from "./quantity.ts";

type Field = "name" | "unit" | "packSize" | "minimum";

/** Ingredients are weighed, measured or counted. Only a batch makes portions. */
const units: StockUnit[] = ["g", "ml", "pcs"];

type IngredientFormProps = {
  /** Leave it out to add a new one. */
  ingredient?: Ingredient;
  /** Puts the cursor in the first field. */
  autoFocus?: boolean;
  /** What the button says. */
  submit: string;
  onSubmit: (input: IngredientInput) => Promise<string | void>;
};

export function IngredientForm({
  ingredient,
  autoFocus,
  submit,
  onSubmit,
}: IngredientFormProps) {
  const [unit, setUnit] = useState<StockUnit>(ingredient?.unit ?? "g");
  const amount = (value?: number) => (value ? formatQuantity(value) : "");

  return (
    <Form<Field> onSubmit={(values) => onSubmit(readIngredient(values))}>
      <TextField
        label="Nama"
        name="name"
        defaultValue={ingredient?.name}
        maxLength={100}
        autoComplete="off"
        autoFocus={autoFocus}
        required
      />
      <SelectField
        label="Satuan"
        name="unit"
        hint="Yang dipakai di resep dan saat menghitung stok, misalnya gram untuk biji kopi."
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
        label="Isi per kemasan"
        name="packSize"
        hint={`Dalam ${unitLabels[unit]}, misalnya 1000 untuk sekotak susu 1 liter. Kosongkan kalau tidak dibeli per kemasan.`}
        defaultValue={amount(ingredient?.packSize)}
        inputMode="decimal"
        autoComplete="off"
      />
      <TextField
        label="Batas stok menipis"
        name="minimum"
        hint={`Dalam ${unitLabels[unit]}. Kalau sisa stoknya di bawah ini, bahannya ditandai. Boleh kosong.`}
        defaultValue={amount(ingredient?.minimum)}
        inputMode="decimal"
        autoComplete="off"
      />
      <SubmitButton>{submit}</SubmitButton>
    </Form>
  );
}

function readIngredient(values: Record<Field, string>): IngredientInput {
  const { name, unit, packSize, minimum } = values;
  return {
    name,
    unit: unit as StockUnit,
    packSize: packSize.trim() ? readAmount("packSize", packSize) : undefined,
    minimum: minimum.trim() ? readAmount("minimum", minimum) : 0,
  };
}
