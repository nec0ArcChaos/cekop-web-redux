import { Button } from "@cerita-kopi/ui/button.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { useMutation } from "@tanstack/react-query";
import {
  exportFile,
  type OutgoingFile,
  type Outcome,
  type Way,
} from "./export-file.ts";
import styles from "./export-buttons.module.css";

const done: Record<Outcome, string> = {
  shared: "sudah dibagikan",
  saved: "sudah disimpan",
  downloaded: "sudah diunduh",
};

type Props<File extends OutgoingFile> = {
  /** Names the two buttons together for screen readers, such as "Cadangkan". */
  label: string;
  /** Makes the file when a button is pressed. */
  file: () => File | Promise<File>;
  /** After the file was shared or saved, not when the person cancels. */
  onExported?: (file: File) => Promise<unknown>;
  /** After the success message, such as what to do next with the file. */
  next?: string;
};

/** "Bagikan" and "Simpan di tablet" for a file, and what came of it. */
export function ExportButtons<File extends OutgoingFile>({
  label,
  file,
  onExported,
  next,
}: Props<File>) {
  const give = useMutation({
    mutationFn: async (way: Way) => {
      const made = await file();
      const outcome = await exportFile(made, way);
      if (!outcome) return null;
      await onExported?.(made);
      return `${made.name} ${done[outcome]}.${next ? ` ${next}` : ""}`;
    },
  });
  const press = (way: Way) => {
    if (!give.isPending) give.mutate(way);
  };
  const busy = (way: Way) => give.isPending && give.variables === way;

  return (
    <>
      {give.error && <Notice kind="error">{give.error.message}</Notice>}
      {give.data && <Notice kind="success">{give.data}</Notice>}
      <div className={styles.buttons} role="group" aria-label={label}>
        <Button aria-busy={busy("share")} onClick={() => press("share")}>
          Bagikan
        </Button>
        <Button
          look="secondary"
          aria-busy={busy("save")}
          onClick={() => press("save")}
        >
          Simpan di tablet
        </Button>
      </div>
    </>
  );
}
