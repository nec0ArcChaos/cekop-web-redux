import { ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { Field, type FieldProps } from "../../components/field.tsx";
import form from "../../components/form.module.css";
import { joinMenu, splitMenu } from "./menu-choices.ts";
import { MenuWindow } from "./menu-window.tsx";

type MenuFieldProps = FieldProps & { defaultValue: string };

/** Opens a window to choose from the menu of the café. */
export function MenuField({ label, name, hint, defaultValue }: MenuFieldProps) {
  const [menu, setMenu] = useState(defaultValue);
  const [choosing, setChoosing] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <Field label={label} name={name} hint={hint}>
        {({ name, ...field }) => (
          <>
            <input
              ref={input}
              type="hidden"
              name={name}
              value={menu}
              required
            />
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
            <ChevronRight className={form.arrow} size={20} aria-hidden="true" />
          </>
        )}
      </Field>
      {choosing && (
        <MenuWindow
          chosen={splitMenu(menu)}
          onChoose={(names) => {
            setMenu(joinMenu(names));
            // Tells the form that the field has changed, as typing would.
            input.current?.dispatchEvent(new Event("input", { bubbles: true }));
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </>
  );
}
