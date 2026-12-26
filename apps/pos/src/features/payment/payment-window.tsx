import { Button } from "@cerita-kopi/ui/button.tsx";
import { closeDialog } from "@cerita-kopi/ui/close-dialog.ts";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { paymentNames } from "@cerita-kopi/ui/order-names.ts";
import { useState } from "react";
import { Segmented } from "../../components/segmented.tsx";
import { CashForm } from "./cash-form.tsx";
import type { Payment } from "./payment.ts";
import styles from "./payment-window.module.css";

type Method = Payment["method"];

const methods = (Object.keys(paymentNames) as Method[]).map((value) => ({
  value,
  label: paymentNames[value],
}));

type PaymentWindowProps = {
  total: number;
  onPay: (payment: Payment) => void;
  onClose: () => void;
};

export function PaymentWindow({ total, onPay, onClose }: PaymentWindowProps) {
  const [method, setMethod] = useState<Method>("cash");

  return (
    <Dialog title="Pembayaran" compact onClose={onClose}>
      <div className={styles.content}>
        <p className={styles.total}>{formatRupiah(total)}</p>
        {total > 0 ? (
          <>
            <Segmented
              label="Cara bayar"
              options={methods}
              value={method}
              onChange={setMethod}
            />
            {method === "cash" ? (
              <CashForm
                total={total}
                onPay={(received) => onPay({ method, received })}
              />
            ) : (
              <>
                <p>
                  Minta pelanggan memindai QRIS dan membayar jumlah di atas.
                  Pastikan uang sudah masuk sebelum melanjutkan.
                </p>
                <Button
                  onClick={(event) => {
                    closeDialog(event);
                    onPay({ method });
                  }}
                >
                  Uang sudah masuk
                </Button>
              </>
            )}
          </>
        ) : (
          <>
            <p>Pesanan ini gratis, sehingga tidak ada yang perlu dibayar.</p>
            <Button
              onClick={(event) => {
                closeDialog(event);
                onPay({ method: "cash", received: 0 });
              }}
            >
              Selesai
            </Button>
          </>
        )}
      </div>
    </Dialog>
  );
}
