import type { Category } from "@cerita-kopi/api";
import { Button } from "@cerita-kopi/ui/button.tsx";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import form from "@cerita-kopi/ui/form.module.css";
import {
  listChoices,
  searchMenu,
  type MenuChoice,
} from "@cerita-kopi/ui/menu/choices.ts";
import list from "@cerita-kopi/ui/menu/menu-list.module.css";
import { SoldOut } from "@cerita-kopi/ui/menu/sold-out.tsx";
import { useSetSoldOut } from "@cerita-kopi/ui/menu/use-set-sold-out.ts";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { SearchField } from "@cerita-kopi/ui/search-field.tsx";
import { useState } from "react";

/** For whoever makes the last one, or has more of it again. */
export function SoldOutButton({ menu }: { menu: Category[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button look="secondary" onClick={() => setOpen(true)}>
        Tandai habis
      </Button>
      {open && <SoldOutWindow menu={menu} onClose={() => setOpen(false)} />}
    </>
  );
}

type SoldOutWindowProps = { menu: Category[]; onClose: () => void };

function SoldOutWindow({ menu, onClose }: SoldOutWindowProps) {
  const [search, setSearch] = useState("");
  const categories = searchMenu(listChoices(menu), search);

  return (
    <Dialog title="Centang yang habis" onClose={onClose}>
      <div className={list.search}>
        <SearchField label="Cari menu" value={search} onChange={setSearch} />
      </div>
      <div className={list.list}>
        {categories.length === 0 && (
          <p>Tidak ada menu yang cocok dengan pencarian ini.</p>
        )}
        {categories.map(({ name, choices }) => (
          <fieldset key={name} className={list.category}>
            <legend>{name}</legend>
            {choices.map((choice) => (
              <ChoiceRow key={choice.id} choice={choice} />
            ))}
          </fieldset>
        ))}
      </div>
    </Dialog>
  );
}

/** Tells the server right away, so it also shows on other devices. */
function ChoiceRow({ choice }: { choice: MenuChoice }) {
  const { mutate, isPending, variables, error } = useSetSoldOut(choice.id);
  const soldOut = isPending ? variables : choice.soldOut;
  return (
    <>
      <label className={form.choiceWithEnd}>
        <input
          type="checkbox"
          checked={soldOut}
          onChange={({ target }) => {
            if (!isPending) mutate(target.checked);
          }}
        />
        <span>{choice.name}</span>
        {soldOut && <SoldOut />}
      </label>
      {error && <Notice kind="error">{error.message}</Notice>}
    </>
  );
}
