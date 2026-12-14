import { api } from "@cerita-kopi/api";

const MINUTE = 60_000;

/**
 * An open page keeps asking the server for news. Without this, the server would
 * take that for someone at work, and never log out a page that was left open.
 */
export function markUnattendedRequests() {
  let lastUse = Date.now();
  for (const event of ["pointerdown", "keydown", "wheel"]) {
    window.addEventListener(event, () => (lastUse = Date.now()), {
      capture: true,
      passive: true,
    });
  }

  api.use({
    onRequest({ request }) {
      if (Date.now() - lastUse > MINUTE) request.headers.set("Unattended", "1");
    },
  });
}
