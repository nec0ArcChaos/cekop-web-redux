import { Button } from "@cerita-kopi/ui/button.tsx";
import { closeDialog } from "@cerita-kopi/ui/close-dialog.ts";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import styles from "./clear-button.module.css";

/** For a customer who changes their mind. */
export function ClearButton({ onClear }: { onClear: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button
        look="secondary"
        aria-label="Kosongkan pesanan"
        onClick={() => setAsking(true)}
      >
        <Trash2 size={18} aria-hidden="true" />
      </Button>
      {asking && (
        <Dialog
          title="Kosongkan pesanan?"
          compact
          onClose={() => setAsking(false)}
        >
          <div className={styles.content}>
            <p>Semua yang sudah dipilih akan hilang dari pesanan ini.</p>
            <Button
              onClick={(event) => {
                closeDialog(event);
                onClear();
              }}
            >
              Kosongkan
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
