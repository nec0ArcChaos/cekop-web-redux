import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { ThemeButton } from "./theme-button.tsx";

const page = document.documentElement;

afterEach(() => {
  localStorage.clear();
  delete page.dataset.theme;
  Reflect.deleteProperty(document, "startViewTransition");
});

const tap = (name: string) =>
  userEvent.click(screen.getByRole("button", { name }));

test("changes right away in a browser that cannot fade", async () => {
  render(<ThemeButton />);
  await tap("Mode gelap");
  expect(page.dataset.theme).toBe("dark");
  expect(localStorage.getItem("theme")).toBe("dark");
  await tap("Mode terang");
  expect(page.dataset.theme).toBe("light");
});

test("changes the page once the browser is ready to fade", async () => {
  const start = vi.fn<(change: () => void) => void>();
  Object.assign(document, { startViewTransition: start });
  render(<ThemeButton />);
  await tap("Mode gelap");
  expect(page.dataset.theme).toBeUndefined();

  act(start.mock.calls[0][0]);
  expect(page.dataset.theme).toBe("dark");
  expect(screen.getByRole("button", { name: "Mode terang" })).toBeTruthy();
});
