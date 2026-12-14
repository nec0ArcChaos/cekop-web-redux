import { createContext, use } from "react";

/** Messages by field name. */
export type Mistakes = Partial<Record<string, string>>;

/** What came of saving the form, unless it is about a field. */
export type Answer = { kind: "success" | "error"; text: string };

type FormState = {
  busy: boolean;
  mistakes: Mistakes;
  answer?: Answer;
  /** Call this when fields disappear. It clears what the form said so far. */
  forget: () => void;
};

export const FormContext = createContext<FormState>({
  busy: false,
  mistakes: {},
  forget: () => {},
});

/** What is wrong with a field, if anything. */
export function useMistake(field: string): string | undefined {
  return use(FormContext).mistakes[field];
}
