import { Button } from "@cerita-kopi/ui/button.tsx";
import { closeDialog } from "@cerita-kopi/ui/close-dialog.ts";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import styles from "./log-out-window.module.css";
import { isAdmin, useAccount } from "./session.ts";

type LogOutWindowProps = { onLogOut: () => void; onClose: () => void };

/** Without the password, nobody gets back in, so it says what that takes. */
export function LogOutWindow({ onLogOut, onClose }: LogOutWindowProps) {
  const account = useAccount();
  return (
    <Dialog title="Keluar dari kasir?" compact onClose={onClose}>
      <div className={styles.content}>
        <p>
          Untuk masuk lagi, kamu perlu username <b>{account.username}</b> dan
          password-nya.
        </p>
        <p>
          {isAdmin(account)
            ? "Kalau password-nya lupa, kamu perlu kode pemulihan. Pastikan kode itu masih kamu simpan."
            : "Kalau password-nya lupa, hanya admin yang bisa menggantinya."}
        </p>
        <div className={styles.buttons}>
          <Button look="secondary" onClick={closeDialog}>
            Batal
          </Button>
          <Button
            onClick={(event) => {
              closeDialog(event);
              onLogOut();
            }}
          >
            Ya, keluar
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
