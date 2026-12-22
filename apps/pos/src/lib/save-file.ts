/** Saves a file on the device, usually in Downloads. */
export function saveFile(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers are still reading it right after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
