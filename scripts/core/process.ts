// Bound each individual renderer or inspector call, including repeated TeX passes.
export function toolTimeout() {
  const value = Number(process.env.NOTAYA_TIMEOUT_MS ?? 120000);
  if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647)
    throw Error("NOTAYA_TIMEOUT_MS must be a positive integer up to 2147483647");
  return value;
}
