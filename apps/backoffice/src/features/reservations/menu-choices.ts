// A reservation keeps the names as text, so it still says what was chosen when
// the menu changes later. The names themselves can have a comma.
const separator = " + ";

export const joinMenu = (names: string[]) => names.join(separator);

export const splitMenu = (menu: string) =>
  menu.split(separator).filter((name) => name !== "");
