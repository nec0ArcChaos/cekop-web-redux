import type { Batch, RecipeLine } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { LinkList, LinkRow } from "@cerita-kopi/ui/link-list.tsx";
import { Page, Section } from "../../components/page.tsx";
import { LoadItem } from "./load-item.tsx";
import { batchesPage } from "./paths.ts";
import { formatQuantity, unitLabels } from "./quantity.ts";
import { batchesQuery, useSetBatchActive } from "./stock.ts";
import { SwitchSection } from "./switch-section.tsx";

export function BatchPage() {
  return (
    <LoadItem
      query={useQuery(batchesQuery)}
      missing={{ title: "Batch tidak ditemukan", parent: batchesPage }}
    >
      {(batch) => <ShowBatch batch={batch} />}
    </LoadItem>
  );
}

function ShowBatch({ batch }: { batch: Batch }) {
  const { id, name, unit, yield: made, active, lines, usedIn } = batch;
  const setActive = useSetBatchActive(id);

  return (
    <Page
      title={name}
      intro={`1 batch = ${formatQuantity(made, unit)}${active ? "" : ", tidak dipakai lagi"}`}
      parent={batchesPage}
      actions={
        <ButtonLink look="secondary" to={`/stok/batch/${id}/ubah`}>
          Ubah
        </ButtonLink>
      }
    >
      <Section title="Resep 1 batch">
        <LinkList>
          {lines.map((line) => (
            <LineRow key={pathOf(line)} line={line} batch={batch} />
          ))}
        </LinkList>
      </Section>
      <Section title="Dipakai di">
        {usedIn.length > 0 ? (
          <LinkList>
            {usedIn.map((other) => (
              <LinkRow
                key={other.id}
                to={`/stok/batch/${other.id}`}
                title={other.name}
              />
            ))}
          </LinkList>
        ) : (
          <p>Belum ada batch lain yang memakai batch ini.</p>
        )}
      </Section>
      <SwitchSection
        name={name}
        active={active}
        kind="batch"
        setActive={setActive}
      />
    </Page>
  );
}

const pathOf = ({ ingredientId, batchId }: RecipeLine) =>
  batchId ? `/stok/batch/${batchId}` : `/stok/bahan/${ingredientId}`;

function LineRow({ line, batch }: { line: RecipeLine; batch: Batch }) {
  const { name, quantity, unit, active } = line;
  const each = formatQuantity(quantity / batch.yield, unit);

  return (
    <LinkRow
      to={pathOf(line)}
      title={active ? name : `${name} (tidak dipakai lagi)`}
      value={formatQuantity(quantity, unit)}
    >
      <p>
        {each} per {unitLabels[batch.unit]}
      </p>
    </LinkRow>
  );
}
