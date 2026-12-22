import type { ReservationPrice } from "@cerita-kopi/api";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { MoneyField } from "@cerita-kopi/ui/money-field.tsx";
import { formatRupiah, readRupiah } from "@cerita-kopi/ui/money.ts";
import { Section } from "../../components/page.tsx";
import { useEditPrice } from "./reservation-settings.ts";

const intro =
  "Harga reservasi adalah semua menu yang dipilih ditambah biaya ini, sekali per reservasi.";

/** Only owners change prices, so the others only get to read it. */
export function PriceSection({ price: { fee } }: { price: ReservationPrice }) {
  const { owner } = useUser();
  const edit = useEditPrice();

  return (
    <Section title="Biaya reservasi" intro={intro}>
      {owner ? (
        <Form<"fee">
          onSubmit={async ({ fee }) => {
            await edit.mutateAsync({ fee: readRupiah(fee) });
            return "Perubahan sudah disimpan.";
          }}
        >
          <MoneyField
            label="Biaya reservasi"
            name="fee"
            hint="Berlaku untuk reservasi yang dikonfirmasi setelah ini. Yang sudah dikonfirmasi tetap dengan biaya lamanya."
            defaultValue={String(fee)}
            required
          />
          <SubmitButton>Simpan</SubmitButton>
        </Form>
      ) : (
        <p>Sekarang {formatRupiah(fee)}. Hanya owner yang bisa mengubahnya.</p>
      )}
    </Section>
  );
}
