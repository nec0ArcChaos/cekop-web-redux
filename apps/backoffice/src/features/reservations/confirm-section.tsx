import type { Bartender, Preparation, Reservation } from "@cerita-kopi/api";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Section } from "../../components/page.tsx";
import { readPreparation, type PreparationField } from "./form-values.ts";
import { PreparationFields } from "./preparation-fields.tsx";

type ConfirmSectionProps = {
  reservation: Reservation;
  bartenders: Bartender[];
  /** The reservation fee that comes on top of the menu. */
  fee: number;
  onConfirm: (preparation: Preparation) => Promise<void>;
};

export function ConfirmSection({
  reservation,
  bartenders,
  fee,
  onConfirm,
}: ConfirmSectionProps) {
  return (
    <Section title="Konfirmasi">
      <Form<PreparationField>
        onSubmit={(values) => onConfirm(readPreparation(values))}
      >
        <PreparationFields
          reservation={reservation}
          bartenders={bartenders}
          fee={fee}
        />
        <SubmitButton>Konfirmasi</SubmitButton>
      </Form>
    </Section>
  );
}
