import type { DaySales } from "@cerita-kopi/api";
import { useState } from "react";

/** The text in each field, by the id of the variant. Empty is the same as 0. */
export type Quantities = Record<number, string>;

/** It only fits the day as it was then. */
type Draft = { version: number; quantities: Quantities };

/**
 * What someone fills in for a day. It stays in this browser tab until it is
 * saved, because the count takes a while and the page can be left by accident.
 */
export function useQuantities({ date, version, sale }: DaySales) {
  const key = `sales ${date}`;
  const [draft, setDraft] = useState(() => readDraft(key, version));
  const [resumed, setResumed] = useState(draft !== undefined);
  const quantities = draft ?? quantitiesOf(sale);

  const forget = () => sessionStorage.removeItem(key);

  return {
    quantities,
    /** Whether these were filled in before, but not saved. */
    resumed,
    change(variantId: number, quantity: string) {
      const changed = { ...quantities, [variantId]: quantity };
      const next: Draft = { version, quantities: changed };
      sessionStorage.setItem(key, JSON.stringify(next));
      setDraft(changed);
    },
    startOver() {
      forget();
      setDraft(undefined);
      setResumed(false);
    },
    /** For when everything is saved. */
    forget,
  };
}

function readDraft(key: string, version: number): Quantities | undefined {
  const text = sessionStorage.getItem(key);
  if (!text) return undefined;
  const draft = JSON.parse(text) as Draft;
  return draft.version === version ? draft.quantities : undefined;
}

function quantitiesOf(sale: DaySales["sale"]): Quantities {
  const items = sale?.items ?? [];
  return Object.fromEntries(
    items.map(({ variantId, quantity }) => [variantId, String(quantity)]),
  );
}
