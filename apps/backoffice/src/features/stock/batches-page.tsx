import type { Batch } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import { stockPage } from "./paths.ts";
import { formatQuantity } from "./quantity.ts";
import { batchesQuery } from "./stock.ts";

export function BatchesPage() {
  const batches = useQuery(batchesQuery);

  return (
    <Page
      title="Batch"
      intro="Racikan yang dibuat sekaligus. Saat menu terjual, bahannya berkurang menurut resep batch."
      parent={stockPage}
      actions={
        <ButtonLink to="/stok/batch/baru">
          <Plus size={20} aria-hidden="true" />
          Tambah batch
        </ButtonLink>
      }
    >
      <Loaded query={batches}>{(all) => <Batches batches={all} />}</Loaded>
    </Page>
  );
}

function Batches({ batches }: { batches: Batch[] }) {
  if (batches.length === 0) {
    return (
      <p>
        Belum ada batch. Satu batch adalah resep racikan, misalnya base kopi
        susu yang cukup untuk 8 gelas.
      </p>
    );
  }
  const made = batches.filter(({ active }) => active);
  const notMade = batches.filter(({ active }) => !active);
  return (
    <>
      {made.length > 0 && (
        <Section look="plain" title="Dibuat">
          <BatchList batches={made} />
        </Section>
      )}
      {notMade.length > 0 && (
        <Section look="plain" title="Tidak dipakai lagi">
          <BatchList batches={notMade} />
        </Section>
      )}
    </>
  );
}

function BatchList({ batches }: { batches: Batch[] }) {
  return (
    <LinkList>
      {batches.map(({ id, name, unit, yield: made, lines }) => (
        <LinkRow
          key={id}
          to={`/stok/batch/${id}`}
          title={name}
          value={formatQuantity(made, unit)}
        >
          <p>{lines.map((line) => line.name).join(", ")}</p>
        </LinkRow>
      ))}
    </LinkList>
  );
}
