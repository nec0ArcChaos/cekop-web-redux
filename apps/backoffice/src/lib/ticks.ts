/**
 * Round numbers from just below the lowest amount to just above the highest,
 * always with 0 among them.
 */
export function ticksFor(highest: number, lowest = 0): number[] {
  const high = Math.max(0, highest);
  const low = Math.min(0, lowest);
  if (high === low) return [0];
  const rough = (high - low) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10]
    .map((times) => times * power)
    .find((candidate) => candidate >= rough) as number;
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  // `|| 0` keeps -0 out, which would show as "-0".
  return Array.from(
    { length: last - first + 1 },
    (_, i) => (first + i) * step || 0,
  );
}
