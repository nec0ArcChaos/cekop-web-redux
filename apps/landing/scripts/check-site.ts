import { site } from "../src/config/site.ts";

const reminders: string[] = [];

if (!/^62[1-9]\d{7,12}$/.test(site.whatsapp)) {
  reminders.push(
    `whatsapp "${site.whatsapp}" is not a real number. Write it as 62 followed by the number without its first 0.`,
  );
}
if (new URL(site.url).hostname.endsWith(".example")) {
  reminders.push(
    `url "${site.url}" is an example. Shared links need the real address to show their preview image.`,
  );
}

if (reminders.length > 0) {
  console.warn("\nBefore going live, update src/config/site.ts:");
  for (const reminder of reminders) console.warn(`  - ${reminder}`);
  console.warn("");
}
