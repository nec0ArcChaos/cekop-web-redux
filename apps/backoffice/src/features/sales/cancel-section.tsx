import { Form, SubmitButton } from "../../components/form.tsx";
import { Section } from "../../components/page.tsx";
import { TextField } from "../../components/text-field.tsx";

type CancelSectionProps = { onCancel: (reason: string) => Promise<void> };

export function CancelSection({ onCancel }: CancelSectionProps) {
  return (
    <Section title="Salah tanggal?">
      <p>
        Batalkan penjualannya, lalu isi di tanggal yang benar. Yang dibatalkan
        tidak dihitung lagi, tapi catatannya tetap ada di sini.
      </p>
      <Form<"reason"> onSubmit={({ reason }) => onCancel(reason)}>
        <TextField
          label="Alasan"
          name="reason"
          maxLength={200}
          autoComplete="off"
          required
        />
        <SubmitButton look="secondary">Batalkan penjualan</SubmitButton>
      </Form>
    </Section>
  );
}
