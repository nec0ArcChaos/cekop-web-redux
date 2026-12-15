import type { ReservationWebsite } from "@cerita-kopi/api";
import { CheckboxGroup } from "../../components/checkbox-group.tsx";
import { Form, SubmitButton } from "../../components/form.tsx";
import { Section } from "../../components/page.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useEditWebsite } from "./reservation-settings.ts";

export function WebsiteSection({
  website: { daysAhead, delivery, replyTime },
}: {
  website: ReservationWebsite;
}) {
  const edit = useEditWebsite();

  return (
    <Section
      title="Formulir di website"
      intro="Hari yang penuh atau tutup tidak bisa dipilih di sana."
    >
      <Form<"daysAhead" | "delivery" | "replyTime">
        onSubmit={async ({ daysAhead, delivery, replyTime }) => {
          await edit.mutateAsync({
            daysAhead: Number(daysAhead),
            delivery: delivery === "yes",
            replyTime,
          });
          return "Perubahan sudah disimpan.";
        }}
      >
        <TextField
          label="Bisa dipesan untuk berapa hari ke depan"
          name="daysAhead"
          type="number"
          hint="Termasuk hari ini, selama jam reservasinya belum lewat. Paling banyak 60."
          defaultValue={daysAhead}
          min={1}
          max={60}
          required
        />
        <CheckboxGroup
          label="Diantar"
          name="delivery"
          options={[
            {
              value: "yes",
              label: "Pelanggan bisa minta diantar",
              hint: "Mereka menulis alamatnya. Ongkos kirimnya kamu isi saat mengonfirmasi.",
            },
          ]}
          defaultValue={delivery ? ["yes"] : []}
        />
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
