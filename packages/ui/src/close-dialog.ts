/** For the click on a button in a window, or when its form is done. */
export function closeDialog({ currentTarget }: { currentTarget: HTMLElement }) {
  currentTarget.closest("dialog")?.close();
}
