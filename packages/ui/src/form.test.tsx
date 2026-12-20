import { ApiError } from "@cerita-kopi/api";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { Form, SubmitButton } from "./form.tsx";
import { TextField } from "./text-field.tsx";

test("says that it is saved until someone goes on", async () => {
  const save = vi.fn<() => Promise<string>>();
  render(
    <Form onSubmit={save}>
      <TextField label="Nama" name="name" />
      <SubmitButton>Simpan</SubmitButton>
    </Form>,
  );
  const button = screen.getByRole("button");

  save.mockResolvedValue("Sudah disimpan.");
  await userEvent.click(button);
  const notice = await screen.findByRole("status");
  expect(notice.textContent).toBe("Sudah disimpan.");
  await userEvent.type(screen.getByLabelText("Nama"), "Sari");
  expect(screen.queryByRole("status")).toBeNull();

  await userEvent.click(button);
  await screen.findByRole("status");
  const message = "Nama ini sudah dipakai.";
  const fields = [{ name: "name", message }];
  save.mockRejectedValue(
    new ApiError(422, { status: 422, detail: message, fields }),
  );
  await userEvent.click(button);
  await screen.findByText(message);
  expect(screen.queryByRole("status")).toBeNull();
});
