import { ApiError } from "@cerita-kopi/api";
import {
  use,
  useState,
  type InputEvent,
  type ReactNode,
  type SubmitEvent,
} from "react";
import { Button, type Look } from "./button.tsx";
import { FormContext, type Answer, type Mistakes } from "./form-context.ts";
import { Notice } from "./notice.tsx";
import { Refusal } from "./refusal.ts";
import styles from "./form.module.css";

type FieldElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

type FormProps<Field extends string> = {
  /**
   * Gets the fields by name once they are filled in correctly, with the button
   * that was pressed if it has a name. The form shows the text it returns, or
   * the error if the server refuses the fields.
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
  const [answer, setAnswer] = useState<Answer>();

  function showMistakes(form: HTMLFormElement, found: Mistakes) {
    setMistakes(found);
    const first = fieldsOf(form).find((field) => found[field.name]);
    // A hidden field has a button right after it, which fills it in.
    const target = first?.type === "hidden" ? first.nextElementSibling : first;
    if (target instanceof HTMLElement) target.focus();
  }

  function forget() {
    setMistakes({});
    setAnswer(undefined);
  }

  /** What the form said no longer applies once someone changes a field. */
  function handleInput(event: InputEvent<HTMLFormElement>) {
    const { name } = event.target as FieldElement;
    if (mistakes[name]) setMistakes({ ...mistakes, [name]: undefined });
    setAnswer(undefined);
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const form = event.currentTarget;
    const found = findMistakes(form);
    setAnswer(undefined);
    showMistakes(form, found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      const values = Object.fromEntries(
        new FormData(form, event.nativeEvent.submitter),
      );
      const text = await onSubmit(values as Record<Field, string>, form);
      if (text) setAnswer({ kind: "success", text });
    } catch (error) {
      if (!(error instanceof ApiError || error instanceof Refusal)) throw error;
      const { fields, message } = error;
      showMistakes(form, fields);
      // It can also be about something that has no field here.
      if (!fieldsOf(form).some(({ name }) => fields[name]))
        setAnswer({ kind: "error", text: message });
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
      <FormContext value={{ busy, mistakes, answer, forget }}>
        {children}
      </FormContext>
    </form>
  );
}

type SubmitButtonProps = { look?: Look; children: ReactNode };

/** Also shows the answer, because the start of a long form is out of sight. */
export function SubmitButton({ look, children }: SubmitButtonProps) {
  const { busy, answer } = use(FormContext);
  return (
    <>
      {answer && <Notice kind={answer.kind}>{answer.text}</Notice>}
      <Button type="submit" look={look} aria-busy={busy}>
        {children}
      </Button>
    </>
  );
}

function fieldsOf(form: HTMLFormElement): FieldElement[] {
  return [
    ...form.querySelectorAll<FieldElement>(
      "input[name], select[name], textarea[name]",
    ),
  ];
}

/**
 * Checks the rules in the HTML, such as `required` and `minLength`, and what a
 * field says with `setCustomValidity`.
 */
function findMistakes(form: HTMLFormElement): Mistakes {
  const found: Mistakes = {};
  for (const field of fieldsOf(form)) {
    // A choice always has its value, whether it is chosen or not.
    const chooses =
      field instanceof HTMLInputElement &&
      (field.type === "radio" || field.type === "checkbox");
    const empty = chooses ? field.validity.valueMissing : !field.value.trim();
    if (field.required && empty) {
      found[field.name] = "Wajib diisi.";
    } else if (
      field instanceof HTMLInputElement &&
      field.value.length < field.minLength
    ) {
      found[field.name] = `Minimal ${field.minLength} karakter.`;
    } else if (field.validity.customError) {
      found[field.name] = field.validationMessage;
    }
  }
  return found;
}
