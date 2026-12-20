import { describe, expect, test } from "vitest";
import { describeDays, describeTimes } from "./schedule";

describe("describeDays", () => {
  test.each([
    [[5, 6], "tiap Jumat dan Sabtu"],
    [[6], "tiap Sabtu"],
    [[0, 5, 6], "tiap Jumat, Sabtu, dan Minggu"],
    [[0, 1, 2, 3, 4, 5, 6], "tiap hari"],
  ])("%j is %s", (weekdays, described) => {
    expect(describeDays(weekdays)).toBe(described);
  });
});

describe("describeTimes", () => {
  test("a session may end after midnight", () => {
    expect(describeTimes(["19:00", "23:00"], 3)).toBe(
      "19.00–22.00 atau 23.00–02.00",
    );
  });

  test("keeps the minutes", () => {
    expect(describeTimes(["09:30"], 2)).toBe("09.30–11.30");
  });

  test("lists more sessions in the order of the day", () => {
    expect(describeTimes(["16:00", "10:00", "13:00"], 3)).toBe(
      "10.00–13.00, 13.00–16.00, atau 16.00–19.00",
    );
  });
});
