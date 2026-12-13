import { createContext, use } from "react";

/** Messages by field name. */
export type Mistakes = Partial<Record<string, string>>;

export const FormContext = createContext<{ busy: boolean; mistakes: Mistakes }>(
  { busy: false, mistakes: {} },
);

/** What is wrong with a field, if anything. */
export function useMistake(field: string): string | undefined {
  return use(FormContext).mistakes[field];
}
