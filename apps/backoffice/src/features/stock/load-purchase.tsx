import { ApiError, type StockPurchase } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Fragment, type ReactNode } from "react";
import { useParams } from "react-router";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page } from "../../components/page.tsx";
import { purchasesPage } from "./paths.ts";
import { purchaseQuery } from "./stock.ts";

type LoadPurchaseProps = { children: (purchase: StockPurchase) => ReactNode };

/** Gets the purchase whose number is in the address. */
export function LoadPurchase({ children }: LoadPurchaseProps) {
  const { id } = useParams();
  const purchase = useQuery(purchaseQuery(Number(id)));
  const { error } = purchase;

  // 422 is for something that is not a number at all.
  if (error instanceof ApiError && [404, 422].includes(error.status)) {
    return (
      <Page title="Belanja tidak ditemukan" parent={purchasesPage}>
        <p>Alamatnya mungkin salah ketik.</p>
      </Page>
    );
  }
  return (
    <Loaded query={purchase}>
      {(found) => (
        // With another number in the address, the page has to start over.
        <Fragment key={found.id}>{children(found)}</Fragment>
      )}
    </Loaded>
  );
}
