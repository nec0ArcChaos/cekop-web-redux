import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { SubmitEvent } from "react";
import { expect, test, vi } from "vitest";
import { Button } from "./button.tsx";

test("counts a double click as one", async () => {
  const onClick = vi.fn();
  render(<Button onClick={onClick}>Hapus</Button>);
  const button = screen.getByRole("button");
  await userEvent.dblClick(button);
  expect(onClick).toHaveBeenCalledTimes(1);

  await userEvent.click(button);
  expect(onClick).toHaveBeenCalledTimes(2);
});

test("sends a form once", async () => {
  const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
  render(
    <form onSubmit={onSubmit}>
      <Button type="submit">Simpan</Button>
    </form>,
  );
  await userEvent.dblClick(screen.getByRole("button"));
  expect(onSubmit).toHaveBeenCalledTimes(1);
});
