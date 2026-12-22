import type { PaymentMethod, Reservation } from "@cerita-kopi/api";
import { useUser } from "@cerita-kopi/ui/auth/session.ts";
import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { RadioGroup } from "@cerita-kopi/ui/checkbox-group.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { MoneyField } from "@cerita-kopi/ui/money-field.tsx";
import { formatRupiah, readRupiah } from "@cerita-kopi/ui/money.ts";
import { Section } from "../../components/page.tsx";
import { formatMoment } from "../../lib/dates.ts";
import { describePrice, paymentLabels } from "./payment.ts";
import { useCancelPayment, usePay, useSetPrice } from "./reservations.ts";

/**
 * What the customer pays, and whether they did. Only owners can change the
 * price, or take back a payment that was written down by mistake.
 */
export function PaymentSection({ reservation }: { reservation: Reservation }) {
  const { owner } = useUser();
  const { payable, payment } = reservation;
  if (!payable && !payment) return null;

  return (
    <Section title="Pembayaran">
      <p>Harganya {describePrice(reservation)}.</p>
      {payment ? (
        <Paid reservation={reservation} canCancel={owner} />
      ) : (
        <>
          <PayForm reservation={reservation} />
          {owner && <PriceForm reservation={reservation} />}
        </>
      )}
    </Section>
  );
}

function PayForm({ reservation }: { reservation: Reservation }) {
  const { id, version, price } = reservation;
  const pay = usePay(id);

  return (
    <Form<"method">
      onSubmit={async ({ method }) => {
        await pay.mutateAsync({ version, method: method as PaymentMethod });
      }}
    >
      <RadioGroup
        label="Cara bayar"
        name="method"
        options={[
          { value: "cash", label: "Tunai", hint: "Diterima oleh bartender." },
          {
            value: "transfer",
            label: "Transfer",
            hint: "Sudah masuk ke rekening kafe.",
          },
        ]}
        required
      />
      <SubmitButton>Sudah dibayar {formatRupiah(price)}</SubmitButton>
    </Form>
  );
}

function PriceForm({ reservation }: { reservation: Reservation }) {
  const { id, version, price, menuPrice, fee } = reservation;
  const setPrice = useSetPrice(id);

  return (
    <Form<"price">
      onSubmit={async ({ price }) => {
        await setPrice.mutateAsync({ version, price: readRupiah(price) });
        return "Harganya sudah diubah.";
      }}
    >
      <MoneyField
        label="Ubah harga"
        name="price"
        hint={`Hanya owner yang bisa mengubahnya. Isi ${formatRupiah(menuPrice + fee)} untuk kembali ke harga menu dan biaya reservasi.`}
        defaultValue={String(price)}
        required
      />
      <SubmitButton look="secondary">Simpan harga</SubmitButton>
    </Form>
  );
}

type PaidProps = { reservation: Reservation; canCancel: boolean };

function Paid({ reservation, canCancel }: PaidProps) {
  const { id, version, payment } = reservation;
  const cancel = useCancelPayment(id);
  if (!payment) return null;

  return (
    <>
      <p>
        Sudah dibayar ({paymentLabels[payment.method].toLowerCase()}), dicatat
        oleh {payment.by} pada {formatMoment(payment.at)}.
      </p>
      {canCancel && (
        <ActionButton
          action={cancel}
          onClick={() => cancel.mutate({ version })}
        >
          Batalkan pembayaran
        </ActionButton>
      )}
    </>
  );
}
