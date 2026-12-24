import type { UseQueryResult } from "@tanstack/react-query";
import { Fragment, type ReactNode } from "react";
import { useParams } from "react-router";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { Page } from "../../components/page.tsx";

type LoadItemProps<Item> = {
  query: UseQueryResult<Item[]>;
  /** The page to show when the list does not have it. */
  missing: { title: string; parent: { to: string; label: string } };
  children: (item: Item, all: Item[]) => ReactNode;
};

/** Gets the ingredient or batch whose number is in the address. */
export function LoadItem<Item extends { id: number }>({
  query,
  missing,
  children,
}: LoadItemProps<Item>) {
  const { id } = useParams();

  return (
    <Loaded query={query}>
      {(all) => {
        const item = all.find((one) => String(one.id) === id);
        return item ? (
          // With another number in the address, the page has to start over.
          <Fragment key={id}>{children(item, all)}</Fragment>
        ) : (
          <Page title={missing.title} parent={missing.parent}>
            <p>Alamatnya mungkin salah ketik.</p>
          </Page>
        );
      }}
    </Loaded>
  );
}
