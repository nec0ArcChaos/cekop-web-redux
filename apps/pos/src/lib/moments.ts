/** The time in the café, also if the tablet is set to another time zone. */
const inCafe = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("id-ID", { ...options, timeZone: "Asia/Jakarta" });

const time = inCafe({ timeStyle: "short" });
const short = inCafe({ dateStyle: "short", timeStyle: "short" });
const long = inCafe({ dateStyle: "long", timeStyle: "short" });

/** "14.02" */
export const formatTime = (moment: Date) => time.format(moment);

/** "20/12/26, 14.02" */
export const formatMoment = (moment: Date) => short.format(moment);

/** "20 Desember 2026 pukul 14.02" */
export const formatLongMoment = (moment: Date) => long.format(moment);
