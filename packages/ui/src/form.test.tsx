import { ApiError } from "@cerita-kopi/api";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { Button } from "./button.tsx";
import { RadioGroup } from "./checkbox-group.tsx";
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

test("asks for one of the choices", async () => {
  const save = vi.fn<(values: Record<string, string>) => Promise<void>>();
  render(
    <Form onSubmit={save}>
      <RadioGroup
        label="Cara bayar"
        name="method"
        options={[
          { value: "cash", label: "Tunai" },
          { value: "transfer", label: "Transfer" },
        ]}
        required
      />
      <SubmitButton>Simpan</SubmitButton>
    </Form>,
  );

  await userEvent.click(screen.getByRole("button"));
  await screen.findByText("Wajib diisi.");
  expect(save).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole("radio", { name: "Transfer" }));
  expect(screen.queryByText("Wajib diisi.")).toBeNull();
  await userEvent.click(screen.getByRole("button"));
  expect(save).toHaveBeenCalledWith({ method: "transfer" }, expect.anything());
});

test("tells which button was pressed", async () => {
  const save = vi.fn<(values: Record<string, string>) => Promise<void>>();
  render(
    <Form onSubmit={save}>
      <TextField label="Nama" name="name" defaultValue="Sari" />
      <Button type="submit" name="app" value="whatsapp">
        WhatsApp
      </Button>
      <Button type="submit" name="app" value="business">
        WhatsApp Business
      </Button>
    </Form>,
  );
  const form = expect.any(HTMLFormElement);

  await userEvent.click(screen.getByRole("button", { name: /Business/ }));
  expect(save).toHaveBeenLastCalledWith(
    { name: "Sari", app: "business" },
    form,
  );
  // Enter presses the first one.
  await userEvent.type(screen.getByLabelText("Nama"), "{Enter}");
  expect(save).toHaveBeenLastCalledWith(
    { name: "Sari", app: "whatsapp" },
    form,
  );
});
