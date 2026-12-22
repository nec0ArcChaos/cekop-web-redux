import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { Section } from "../../components/page.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";

type CancelSectionProps = { onCancel: (reason: string) => Promise<void> };

export function CancelSection({ onCancel }: CancelSectionProps) {
  return (
    <Section title="Salah file?">
      <p>
        Batalkan penjualannya kalau file yang diimpor bukan untuk tanggal ini.
        Yang dibatalkan tidak dihitung lagi, tapi catatannya tetap ada di sini.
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
