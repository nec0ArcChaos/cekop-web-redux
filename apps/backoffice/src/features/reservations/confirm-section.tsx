import type { Preparation, Reservation } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Form, SubmitButton } from "../../components/form.tsx";
import { Loaded } from "../../components/loaded.tsx";
import { Section } from "../../components/page.tsx";
import { readPreparation, type PreparationField } from "./form-values.ts";
import { PreparationFields } from "./preparation-fields.tsx";
import { optionsQuery } from "./reservations.ts";

type ConfirmSectionProps = {
  reservation: Reservation;
  onConfirm: (preparation: Preparation) => Promise<void>;
};

export function ConfirmSection({
  reservation,
  onConfirm,
}: ConfirmSectionProps) {
  const options = useQuery(optionsQuery);

  return (
    <Section title="Konfirmasi">
      <Loaded query={options}>
        {({ bartenders }) => (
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
        )}
      </Loaded>
    </Section>
  );
}
