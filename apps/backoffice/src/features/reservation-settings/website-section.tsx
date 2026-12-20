import type { ReservationWebsite } from "@cerita-kopi/api";
import { Form, SubmitButton } from "../../components/form.tsx";
import { Section } from "../../components/page.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useEditWebsite } from "./reservation-settings.ts";

export function WebsiteSection({
  website: { replyTime },
}: {
  website: ReservationWebsite;
}) {
  const edit = useEditWebsite();

  return (
    <Section
      title="Formulir di website"
      intro="Pelanggan mengisi nama, nomor WhatsApp, alamat, dan perasaannya. Sesinya baru mereka ketahui dari pesan konfirmasi."
    >
      <Form<"replyTime">
        onSubmit={async ({ replyTime }) => {
          await edit.mutateAsync({ replyTime });
          return "Perubahan sudah disimpan.";
        }}
      >
        <TextField
          label="Kapan kami membalas"
          name="replyTime"
          hint="Muncul setelah pelanggan mengirim reservasi."
          defaultValue={replyTime}
          maxLength={100}
          autoComplete="off"
          required
        />
        <SubmitButton>Simpan</SubmitButton>
      </Form>
    </Section>
  );
}
