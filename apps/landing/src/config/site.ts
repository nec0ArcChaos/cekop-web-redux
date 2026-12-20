export const site = {
  name: "Cerita Kopi",
  tagline: "Ngopi sambil bercerita",
  description:
    "Satu kursi di bar, secangkir kopi hangat, dan bartender yang siap mendengarkan tanpa menghakimi.",

  // The public address. Shared links use it to find their preview picture.
  url: "https://cerita-kopi.cekop.workers.dev",

  // Digits only: 62, then the number without its first 0.
  whatsapp: "6285179750471",

  reservation: {
    // Where the form sends requests, see "Reservation gateway" in the README.
    // Without an address, it opens WhatsApp with the request typed in.
    gateway:
      process.env.NEXT_PUBLIC_GATEWAY_URL ??
      (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8081" : ""),

    // When the sessions are, as set in the back office. The page describes
    // them, and the form uses the gateway's instead when it can reach it.
    // 0 is Sunday and 6 is Saturday.
    weekdays: [5, 6],
    times: ["19:00", "23:00"],
    hours: 3,
  },
};
