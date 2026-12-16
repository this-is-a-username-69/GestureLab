/** Rounds to `digits` decimals and drops trailing zeros; never returns "-0". */
export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return String(value);
  return String(Number(value.toFixed(digits)));
}