import type { ReservationItem } from "@cerita-kopi/api";
import { ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { Field, type FieldProps } from "@cerita-kopi/ui/field.tsx";
import form from "@cerita-kopi/ui/form.module.css";
import { joinCodes, menuOf } from "./items.ts";
import { MenuWindow } from "./menu-window.tsx";

type MenuFieldProps = FieldProps & {
  items: ReservationItem[];
  /** What the reservation had. It can stay when it is no longer on the menu. */
  before: ReservationItem[];
  /** Shows what was chosen, without a way to change it. */
  locked?: boolean;
  onChange: (items: ReservationItem[]) => void;
};

/** Opens a window to choose from the menu of the café. */
export function MenuField({
  label,
  name,
  hint,
  items,
  before,
  locked = false,
  onChange,
}: MenuFieldProps) {
  const [choosing, setChoosing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const menu = menuOf(items);

  return (
    <>
      <Field label={label} name={name} hint={hint}>
        {({ name, ...field }) => (
          <>
            <input
              ref={input}
              type="hidden"
              name={name}
              value={joinCodes(items)}
              required
            />
            {locked ? (
              <p {...field}>{menu}</p>
            ) : (
              <>
                <button
                  className={form.opener}
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={`${label}: ${menu || "Pilih menu"}`}
                  onClick={() => setChoosing(true)}
                  {...field}
                >
                  {menu || <span className={form.hint}>Pilih menu</span>}
                </button>
                <ChevronRight
                  className={form.arrow}
                  size={20}
                  aria-hidden="true"
                />
              </>
            )}
          </>
        )}
      </Field>
      {choosing && (
        <MenuWindow
          chosen={items}
          before={before}
          onChoose={(chosen) => {
            onChange(chosen);
            // Tells the form that the field has changed, as typing would.
            input.current?.dispatchEvent(new Event("input", { bubbles: true }));
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </>
  );
}
