import { Button } from "@cerita-kopi/ui/button.tsx";
import { Dialog } from "@cerita-kopi/ui/dialog.tsx";
import form from "@cerita-kopi/ui/form.module.css";
import { searchMenu } from "@cerita-kopi/ui/menu/choices.ts";
import list from "@cerita-kopi/ui/menu/menu-list.module.css";
import { SoldOut } from "@cerita-kopi/ui/menu/sold-out.tsx";
import { Notice } from "@cerita-kopi/ui/notice.tsx";
import { SearchField } from "@cerita-kopi/ui/search-field.tsx";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  setSoldOut,
  soldOutQuery,
  type ChoiceGroup,
  type MenuChoice,
} from "./menu.ts";

/** For whoever makes the last one, or has more of it again. */
export function SoldOutButton({ menu }: { menu: ChoiceGroup[] }) {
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

type SoldOutWindowProps = { menu: ChoiceGroup[]; onClose: () => void };

function SoldOutWindow({ menu, onClose }: SoldOutWindowProps) {
  const [search, setSearch] = useState("");
  const categories = searchMenu(menu, search);

  return (
    <Dialog title="Centang menu yang habis" onClose={onClose}>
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
              <ChoiceRow key={choice.code} choice={choice} />
            ))}
          </fieldset>
        ))}
      </div>
    </Dialog>
  );
}

function ChoiceRow({ choice }: { choice: MenuChoice }) {
  const queryClient = useQueryClient();
  const { mutate, isPending, variables, error } = useMutation({
    mutationFn: (soldOut: boolean) => setSoldOut(choice.code, soldOut),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: soldOutQuery.queryKey }),
  });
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
