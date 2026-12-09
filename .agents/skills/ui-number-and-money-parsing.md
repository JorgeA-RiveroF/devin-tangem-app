# Skill: Safe UI quantity parsing and currency formatting

## Context
`Number.parseInt("1e2", 10)` silently returns `1` instead of `100`, and `Intl.NumberFormat` rounds fractional minor units (e.g. `49` cents in `JPY`) to `¥0` under zero-decimal currency defaults.

## Rule
Parse integer form inputs with `Number(raw.trim())` plus `Number.isInteger(n) && n > 0`. In `formatMoneyCents`, set `minimumFractionDigits: 2, maximumFractionDigits: 2` whenever `amountCents % 100 !== 0`.

## Correct
```ts
const qty = Number(raw.trim());
if (!Number.isInteger(qty) || qty <= 0) throw new Error("Invalid quantity");

new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: code,
  ...(amountCents % 100 !== 0 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}),
}).format(amountCents / 100);
```

## Incorrect
```ts
const qty = Number.parseInt(raw, 10); // "1e2" -> 1
new Intl.NumberFormat("en-US", { style: "currency", currency: "JPY" }).format(0.49); // "¥0"
```
