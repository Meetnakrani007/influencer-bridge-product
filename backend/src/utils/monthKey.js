const MONTH_KEY_REGEX = /^\d{4}-\d{2}$/;

/**
 * Returns a UTC "YYYY-MM" month key for a Date/string input.
 */
export function toMonthKey(dateInput = new Date()) {
  if (typeof dateInput === "string" && MONTH_KEY_REGEX.test(dateInput.trim())) {
    return dateInput.trim();
  }
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = safe.getUTCFullYear();
  const month = String(safe.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function isValidMonthKey(value) {
  return typeof value === "string" && MONTH_KEY_REGEX.test(value.trim());
}

/**
 * Returns the last `n` month keys ending at `endMonthKey`, ordered oldest to newest.
 */
export function getLastNMonthKeys(n = 6, endMonthKey = toMonthKey()) {
  const [yStr, mStr] = endMonthKey.split("-");
  const endDate = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, 1));
  const keys = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(
      Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth() - i, 1)
    );
    keys.push(toMonthKey(d));
  }
  return keys;
}
