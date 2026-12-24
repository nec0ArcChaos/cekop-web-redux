import type { StockPurchase } from "@cerita-kopi/api";
import { Link } from "react-router";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import { Details } from "../../components/details.tsx";
import { Page, Section } from "../../components/page.tsx";
import { formatLongDate, formatMoment, monthOf } from "../../lib/dates.ts";
import { formatUnitPrice } from "./levels.ts";
import { LoadPurchase } from "./load-purchase.tsx";
import { purchasesOfMonth } from "./paths.ts";
import { formatQuantity } from "./quantity.ts";
import { useCancelPurchase } from "./stock.ts";

export function PurchasePage() {
  return (
    <LoadPurchase>
      {(purchase) => <ShowPurchase purchase={purchase} />}
    </LoadPurchase>
  );
}

function ShowPurchase({ purchase }: { purchase: StockPurchase }) {
  const { id, version, date, ingredientId, ingredient, unit } = purchase;
  const { quantity, price, opening, shop, note, addedBy, addedAt, cancelled } =
    purchase;
  const cancel = useCancelPurchase(id);

  return (
    <Page
      title={formatRupiah(price)}
      intro={`${ingredient} ${formatQuantity(quantity, unit)}`}
      parent={{ to: purchasesOfMonth(monthOf(date)), label: "Belanja" }}
    >
      {cancel.isSuccess && (
        <Notice kind="success">Belanjanya sudah dibatalkan.</Notice>
      )}
      <Section title={opening ? "Stok awal" : "Belanja"}>
        {opening && (
          <p>Sudah ada waktu stok mulai dicatat, jadi bukan uang keluar.</p>
        )}
        <Details
          items={{
            Tanggal: formatLongDate(date),
            Bahan: <Link to={`/stok/bahan/${ingredientId}`}>{ingredient}</Link>,
            Jumlah: formatQuantity(quantity, unit),
            Harga: formatRupiah(price),
            "Harga satuan": formatUnitPrice(price / quantity, unit),
            Toko: shop,
            Catatan: note,
            Dicatat: `${addedBy}, ${formatMoment(addedAt)}`,
          }}
        />
      </Section>
      {cancelled ? (
        <Section title="Dibatalkan" intro="Tidak dihitung lagi.">
          <Details
            items={{
              Alasan: cancelled.reason,
              Oleh: `${cancelled.by}, ${formatMoment(cancelled.at)}`,
            }}
          />
        </Section>
      ) : (
        <Section title="Salah catat?">
          <p>
            Batalkan belanja ini, lalu catat lagi yang benar. Yang dibatalkan
            tidak dihitung lagi, tapi catatannya tetap ada.
          </p>
          <Form<"reason">
            onSubmit={async ({ reason }) => {
              await cancel.mutateAsync({ version, reason });
            }}
          >
            <TextField
              label="Alasan"
              name="reason"
              maxLength={200}
              autoComplete="off"
              required
            />
            <SubmitButton look="secondary">Batalkan belanja</SubmitButton>
          </Form>
        </Section>
      )}
    </Page>
  );
}
