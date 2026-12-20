import type { MouseEvent } from "react";

/** For the click on a button in a window. */
export function closeDialog({ currentTarget }: MouseEvent<HTMLElement>) {
  currentTarget.closest("dialog")?.close();
}
