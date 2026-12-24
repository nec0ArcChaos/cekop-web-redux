import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { ButtonLink } from "@cerita-kopi/ui/button.tsx";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page, Section } from "../../components/page.tsx";
import { BatchForm } from "./batch-form.tsx";
import { batchesPage } from "./paths.ts";
import { batchesQuery, ingredientsQuery, useAddBatch } from "./stock.ts";

export function AddBatchPage() {
  const ingredients = useQuery(ingredientsQuery);
  const batches = useQuery(batchesQuery);
  const add = useAddBatch();
  const navigate = useNavigate();

  return (
    <Page title="Tambah batch" parent={batchesPage}>
      <Loaded query={ingredients}>
        {(ingredientList) => (
          <Loaded query={batches}>
            {(batchList) =>
              ingredientList.some(({ active }) => active) ? (
                <Section title="Resep batch">
                  <BatchForm
                    ingredients={ingredientList}
                    batches={batchList}
                    submit="Tambah batch"
                    onSubmit={async (input) => {
                      const { id } = await add.mutateAsync(input);
                      await navigate(`/stok/batch/${id}`, { replace: true });
                    }}
                  />
                </Section>
              ) : (
                <Section title="Tambah bahan dulu">
                  <p>Resep batch berisi bahan, misalnya biji kopi dan susu.</p>
                  <div>
                    <ButtonLink to="/stok/bahan/baru">Tambah bahan</ButtonLink>
                  </div>
                </Section>
              )
            }
          </Loaded>
        )}
      </Loaded>
    </Page>
  );
}
