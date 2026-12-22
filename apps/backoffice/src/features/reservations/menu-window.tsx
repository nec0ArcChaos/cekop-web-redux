import type { Category, ReservationItem } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { closeDialog } from "@cerita-kopi/ui/close-dialog.ts";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import form from "@cerita-kopi/ui/form.module.css";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatPrice } from "@cerita-kopi/ui/menu/format-price.ts";
import { formatRupiah } from "@cerita-kopi/ui/money.ts";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";
import { SoldOut } from "@cerita-kopi/ui/menu/sold-out.tsx";
import {
  listChoices,
  matches,
  searchMenu,
} from "@cerita-kopi/ui/menu/choices.ts";
import { SearchField } from "@cerita-kopi/ui/search-field.tsx";
import { menuOf, totalOf } from "./items.ts";
import list from "@cerita-kopi/ui/menu/menu-list.module.css";
import styles from "./menu-window.module.css";

type MenuWindowProps = {
  /** What is ticked to start with. */
  chosen: ReservationItem[];
  /** What the reservation had, with the price it had then. */
  before: ReservationItem[];
  onChoose: (items: ReservationItem[]) => void;
  onClose: () => void;
};

export function MenuWindow({
  chosen,
  before,
  onChoose,
  onClose,
}: MenuWindowProps) {
  const menu = useQuery(menuQuery);
  const [codes, setCodes] = useState(chosen.map(({ code }) => code));
  const items = itemsOf(codes, before, menu.data ?? []);
  const [search, setSearch] = useState("");
  const searchField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // On a phone, the keyboard would cover half of the menu.
    if (matchMedia("(pointer: fine)").matches) searchField.current?.focus();
  }, []);

  return (
    <Dialog title="Pilih menu" onClose={onClose}>
      <div className={list.search}>
        <SearchField
          ref={searchField}
          label="Cari menu"
          value={search}
          onChange={setSearch}
        />
      </div>
      <div className={list.list}>
        <Loaded query={menu}>
          {(categories) => (
            <Choices
              menu={categories}
              search={search}
              before={before}
              codes={codes}
              onChange={setCodes}
            />
          )}
        </Loaded>
      </div>
      <div className={styles.footer}>
        <p aria-live="polite">
          {items.length > 0
            ? `${menuOf(items)}: ${formatRupiah(totalOf(items))}`
            : "Belum ada yang dipilih."}
        </p>
        <Button
          onClick={(event) => {
            onChoose(items);
            closeDialog(event);
          }}
        >
          Pakai
        </Button>
      </div>
    </Dialog>
  );
}

/**
 * What the codes stand for. What the reservation had keeps its price, as the
 * server keeps it.
 */
function itemsOf(
  codes: string[],
  before: ReservationItem[],
  menu: Category[],
): ReservationItem[] {
  const known = new Map(before.map((item) => [item.code, item]));
  for (const { choices } of listChoices(menu)) {
    for (const { code, name, price } of choices) {
      if (!known.has(code)) known.set(code, { code, name, price });
    }
  }
  return codes.flatMap((code) => known.get(code) ?? []);
}

type ChoicesProps = {
  menu: Category[];
  search: string;
  /** What the reservation had, which may no longer be on the menu. */
  before: ReservationItem[];
  codes: string[];
  onChange: (codes: string[]) => void;
};

function Choices({ menu, search, before, codes, onChange }: ChoicesProps) {
  const all = listChoices(menu);
  const known = new Set(
    all.flatMap(({ choices }) => choices.map(({ code }) => code)),
  );
  const offMenu = before.filter(
    ({ code, name }) => !known.has(code) && matches(name, search),
  );
  const categories = searchMenu(all, search);
  const kept = new Map(before.map(({ code, price }) => [code, price]));

  const boxFor = (code: string) => (
    <input
      type="checkbox"
      checked={codes.includes(code)}
      onChange={({ target }) =>
        onChange(
          target.checked
            ? [...codes, code]
            : codes.filter((other) => other !== code),
        )
      }
    />
  );

  if (known.size === 0 && offMenu.length === 0) {
    return <p>Belum ada produk. Tambahkan dulu di halaman Produk.</p>;
  }
  if (categories.length === 0 && offMenu.length === 0) {
    return <p>Tidak ada menu yang cocok dengan pencarian ini.</p>;
  }
  return (
    <>
      {offMenu.length > 0 && (
        <fieldset className={list.category}>
          <legend>Tidak ada di menu</legend>
          {offMenu.map(({ code, name, price }) => (
            <label key={code} className={form.choiceWithEnd}>
              {boxFor(code)}
              <span>{name}</span>
              <span className={styles.price}>{formatPrice(price)}</span>
            </label>
          ))}
        </fieldset>
      )}
      {categories.map(({ name: category, choices }) => (
        <fieldset key={category} className={list.category}>
          <legend>{category}</legend>
          {choices.map(({ id, code, name, price, soldOut }) => (
            <label key={id} className={form.choiceWithEnd}>
              {boxFor(code)}
              <span>
                {name} {soldOut && <SoldOut />}
              </span>
              <span className={styles.price}>
                {formatPrice(kept.get(code) ?? price)}
              </span>
            </label>
          ))}
        </fieldset>
      ))}
    </>
  );
}
