import type { UseMutationResult } from "@tanstack/react-query";
import { ActionButton } from "@cerita-kopi/ui/action-button.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { Section } from "../../components/page.tsx";

type SwitchSectionProps = {
  name: string;
  active: boolean;
  /** What is switched off, such as "bahan". */
  kind: string;
  setActive: UseMutationResult<unknown, Error, boolean>;
};

/** Stops offering an ingredient or a batch for recipes, or offers it again. */
export function SwitchSection({
  name,
  active,
  kind,
  setActive,
}: SwitchSectionProps) {
  return (
    <Section title={active ? "Tidak dipakai lagi?" : "Dipakai lagi?"}>
      {setActive.isSuccess && (
        <Notice kind="success">
          {name}{" "}
          {setActive.variables ? "bisa dipilih lagi." : "tidak dipakai lagi."}
        </Notice>
      )}
      <p>
        {active
          ? `Sembunyikan ${kind} ini dari pilihan resep. Resep yang sudah memakainya tetap sama, dan riwayatnya tetap tersimpan.`
          : `Tampilkan lagi ${kind} ini di pilihan resep.`}
      </p>
      <ActionButton
        action={setActive}
        onClick={() => setActive.mutate(!active)}
      >
        {active ? "Tidak dipakai lagi" : "Pakai lagi"}
      </ActionButton>
    </Section>
  );
}
