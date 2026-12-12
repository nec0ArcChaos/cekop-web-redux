import { site } from "../src/config/site.ts";

if (!/^62[1-9]\d{7,12}$/.test(site.whatsapp)) {
  console.warn(`
Before sharing the site, update src/config/site.ts:
  whatsapp "${site.whatsapp}" is not a real number.
  Write it as 62 followed by the number without its first 0.
`);
}
