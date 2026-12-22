import type { ReactNode } from "react";
import { closeDialog } from "@cerita-kopi/ui/close-dialog.ts";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import { Form, SubmitButton } from "@cerita-kopi/ui/form.tsx";
import { TextField } from "@cerita-kopi/ui/text-field.tsx";
import styles from "./cancel-order-window.module.css";

type CancelOrderWindowProps = {
  number: number;
  onCancel: (reason: string) => Promise<void>;
  onClose: () => void;
  /** What else whoever cancels it should know. */
  children?: ReactNode;
};

export function CancelOrderWindow({
  number,
  onCancel,
  onClose,
  children,
}: CancelOrderWindowProps) {
  return (
    <Dialog title={`Batalkan pesanan ${number}?`} compact onClose={onClose}>
      <div className={styles.content}>
        <p>
          Pesanannya tidak dihitung lagi di penjualan, tapi catatannya tetap
          ada. Ini tidak bisa dikembalikan.
        </p>
        {children}
        <Form<"reason">
          onSubmit={async ({ reason }, form) => {
            await onCancel(reason.trim());
            closeDialog({ currentTarget: form });
          }}
        >
          <TextField
            label="Alasan"
            name="reason"
            maxLength={200}
            autoComplete="off"
            required
          />
          <SubmitButton>Batalkan pesanan</SubmitButton>
        </Form>
      </div>
    </Dialog>
  );
}
