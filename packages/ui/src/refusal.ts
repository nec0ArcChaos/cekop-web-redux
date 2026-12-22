/**
 * Something that an app refuses by itself, without a server. A form shows it
 * the same way as a refusal of the server: at the fields it names, or above the
 * button.
 */
export class Refusal extends Error {
  /** Messages for fields of the form, by field name. */
  readonly fields: Record<string, string>;

  constructor(
    message: string,
    fields: Record<string, string> = {},
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "Refusal";
    this.fields = fields;
  }
}

/** A refusal about one field of a form. */
export const refuseField = (field: string, message: string) =>
  new Refusal(message, { [field]: message });
