import type { Category } from "@cerita-kopi/api";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { closeDialog } from "@cerita-kopi/ui/close-dialog.ts";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import form from "@cerita-kopi/ui/form.module.css";
import { Loaded } from "@cerita-kopi/ui/loaded.tsx";
import { formatPrice } from "@cerita-kopi/ui/menu/format-price.ts";
import { menuQuery } from "@cerita-kopi/ui/menu/menu-query.ts";
import { SoldOut } from "@cerita-kopi/ui/menu/sold-out.tsx";
import { listChoices, matches } from "@cerita-kopi/ui/menu/choices.ts";
import { joinMenu } from "./menu-choices.ts";
import styles from "./menu-window.module.css";

type MenuWindowProps = {
  /** The names that are ticked to start with. */
  chosen: string[];
  onChoose: (names: string[]) => void;
  onClose: () => void;
};

export function MenuWindow({ chosen, onChoose, onClose }: MenuWindowProps) {
  const menu = useQuery(menuQuery);
  const [names, setNames] = useState(chosen);
  const [search, setSearch] = useState("");
  const searchField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // On a phone, the keyboard would cover half of the menu.
    if (matchMedia("(pointer: fine)").matches) searchField.current?.focus();
  }, []);

  return (
    <Dialog title="Pilih menu" onClose={onClose}>
      <div className={styles.search}>
        <div className={form.box}>
          <Search className={form.searchIcon} size={20} aria-hidden="true" />
          <input
            ref={searchField}
            className={form.search}
            type="search"
            aria-label="Cari menu"
            placeholder="Cari menu"
            autoComplete="off"
            enterKeyHint="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>
      <div className={styles.list}>
        <Loaded query={menu}>
          {(categories) => (
            <Choices
              menu={categories}
              search={search}
              before={chosen}
              names={names}
              onChange={setNames}
            />
          )}
        </Loaded>
      </div>
      <div className={styles.footer}>
        <p aria-live="polite">
          {names.length > 0 ? joinMenu(names) : "Belum ada yang dipilih."}
        </p>
        <Button
          onClick={(event) => {
            onChoose(names);
            closeDialog(event);
          }}
        >
          Pakai
        </Button>
      </div>
    </Dialog>
  );
}

type ChoicesProps = {
  menu: Category[];
  search: string;
  /** What the reservation had, which may no longer be on the menu. */
  before: string[];
  names: string[];
  onChange: (names: string[]) => void;
};

function Choices({ menu, search, before, names, onChange }: ChoicesProps) {
  const all = listChoices(menu);
  const known = new Set(
    all.flatMap(({ choices }) => choices.map(({ name }) => name)),
  );
  const offMenu = before.filter(
    (name) => !known.has(name) && matches(name, search),
  );
  const categories = all
    .map(({ name: category, choices }) => ({
      category,
      choices: choices.filter(({ name }) =>
        matches(`${category} ${name}`, search),
      ),
    }))
    .filter(({ choices }) => choices.length > 0);

  const boxFor = (name: string) => (
    <input
      type="checkbox"
      checked={names.includes(name)}
      onChange={({ target }) =>
        onChange(
          target.checked
            ? [...names, name]
            : names.filter((other) => other !== name),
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
        <fieldset className={styles.category}>
          <legend>Tidak ada di menu</legend>
          {offMenu.map((name) => (
            <label key={name} className={form.choiceWithEnd}>
              {boxFor(name)}
              <span>{name}</span>
            </label>
          ))}
        </fieldset>
      )}
      {categories.map(({ category, choices }) => (
        <fieldset key={category} className={styles.category}>
          <legend>{category}</legend>
          {choices.map(({ id, name, price, soldOut }) => (
            <label key={id} className={form.choiceWithEnd}>
              {boxFor(name)}
              <span>
                {name} {soldOut && <SoldOut />}
              </span>
              <span className={styles.price}>{formatPrice(price)}</span>
            </label>
          ))}
        </fieldset>
      ))}
    </>
  );
}
