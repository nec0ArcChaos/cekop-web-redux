import type { Bartender, Preparation, Reservation } from "@cerita-kopi/api";
import { Form, SubmitButton } from "../../components/form.tsx";
import { Section } from "../../components/page.tsx";
import { readPreparation, type PreparationField } from "./form-values.ts";
import { PreparationFields } from "./preparation-fields.tsx";

type ConfirmSectionProps = {
  reservation: Reservation;
  bartenders: Bartender[];
  onConfirm: (preparation: Preparation) => Promise<void>;
};

export function ConfirmSection({
  reservation,
  bartenders,
  onConfirm,
}: ConfirmSectionProps) {
  return (
    <Section title="Konfirmasi">
      <Form<PreparationField>
        onSubmit={(values) => onConfirm(readPreparation(values))}
      >
        <PreparationFields
          reservation={reservation}
          delivery={reservation.delivery}
          bartenders={bartenders}
        />
        <SubmitButton>Konfirmasi</SubmitButton>
      </Form>
    </Section>
  );
}
