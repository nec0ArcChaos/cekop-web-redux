import { ApiError } from "@cerita-kopi/api";
import {
  use,
  useState,
  type InputEvent,
  type ReactNode,
  type SubmitEvent,
} from "react";
import { Button } from "./button.tsx";
import { FormContext, type Mistakes } from "./form-context.ts";
import { Notice } from "./notice.tsx";
import styles from "./form.module.css";

type FieldElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

type FormProps<Field extends string> = {
  /**
   * Gets the fields by name once they are filled in correctly. The form shows
   * the text it returns, or the error if the server refuses the fields.
   */
  onSubmit: (
    values: Record<Field, string>,
    form: HTMLFormElement,
  ) => Promise<string | void>;
  children: ReactNode;
};

export function Form<Field extends string>({
  onSubmit,
  children,
}: FormProps<Field>) {
  const [busy, setBusy] = useState(false);
  const [mistakes, setMistakes] = useState<Mistakes>({});
  const [success, setSuccess] = useState("");
  const [problem, setProblem] = useState("");

  function showMistakes(form: HTMLFormElement, found: Mistakes) {
    setMistakes(found);
    fieldsOf(form)
      .find((field) => found[field.name])
      ?.focus();
  }

  /** The message goes away as soon as someone starts correcting the field. */
  function handleInput(event: InputEvent<HTMLFormElement>) {
    const { name } = event.target as FieldElement;
    if (mistakes[name]) setMistakes({ ...mistakes, [name]: undefined });
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const found = findMistakes(form);
    setSuccess("");
    setProblem("");
    showMistakes(form, found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const values = Object.fromEntries(new FormData(form));
      const message = await onSubmit(values as Record<Field, string>, form);
      if (message) setSuccess(message);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      const { fields, message } = error;
      showMistakes(form, fields);
      // It can also be about something that has no field here.
      if (!fieldsOf(form).some(({ name }) => fields[name])) setProblem(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className={styles.form}
      onInput={handleInput}
      onSubmit={handleSubmit}
      noValidate
    >
      {success && <Notice kind="success">{success}</Notice>}
      {problem && <Notice kind="error">{problem}</Notice>}
      <FormContext value={{ busy, mistakes }}>{children}</FormContext>
    </form>
  );
}

export function SubmitButton({ children }: { children: ReactNode }) {
  const { busy } = use(FormContext);
  return (
    <Button type="submit" aria-busy={busy}>
      {children}
    </Button>
  );
}

function fieldsOf(form: HTMLFormElement): FieldElement[] {
  return [
    ...form.querySelectorAll<FieldElement>(
      "input[name], select[name], textarea[name]",
    ),
  ];
}

/** Checks the rules in the HTML, such as `required` and `minLength`. */
function findMistakes(form: HTMLFormElement): Mistakes {
  const found: Mistakes = {};
  for (const field of fieldsOf(form)) {
    if (field.required && !field.value.trim()) {
      found[field.name] = "Wajib diisi.";
    } else if (
      field instanceof HTMLInputElement &&
      field.value.length < field.minLength
    ) {
      found[field.name] = `Minimal ${field.minLength} karakter.`;
    }
  }
  return found;
}
