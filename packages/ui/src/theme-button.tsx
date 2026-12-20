import { Moon, Sun } from "lucide-react";
import { Button } from "./button.tsx";
import { setTheme, useTheme } from "./theme.ts";

/** Switches this device between dark mode and the normal, white look. */
export function ThemeButton() {
  const dark = useTheme() === "dark";
  const Icon = dark ? Sun : Moon;
  return (
    <Button look="secondary" onClick={() => setTheme(dark ? "light" : "dark")}>
      <Icon size={18} aria-hidden="true" />
      {dark ? "Mode terang" : "Mode gelap"}
    </Button>
  );
}
