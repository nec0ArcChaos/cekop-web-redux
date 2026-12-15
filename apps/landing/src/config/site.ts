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

    // What the form offers when it cannot reach the gateway.
    times: ["10:00", "13:00", "16:00", "19:00"],
    daysAhead: 14,
    maxPerDay: 5,
  },
};
