// Pure formatting helpers — no data, no store, no mock. Safe to import anywhere,
// including live-only pages that must never pull in the mock/store layer.

// Algerian dinar. Coerces strings too (the API returns DecimalFields as
// strings like "3500.00").
export const fmtDA = (n) => new Intl.NumberFormat("fr-DZ").format(Number(n) || 0) + " DA";
