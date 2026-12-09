# Skill: Strict Zod domain bounds

## Context
Inputs that pass loose Zod checks can still fail at the DB or crypto layer (PostgreSQL `int4` overflow, invented 3-letter currency codes, or bcrypt truncating passwords past 72 UTF-8 bytes).

## Rule
Bound Zod schemas to real storage and domain limits: `int4` fields `<= 2_147_483_647`, ISO 4217 currencies checked against `Intl.supportedValuesOf("currency")`, and bcrypt passwords `<= 72` UTF-8 bytes (`Buffer.byteLength(v, "utf8") <= 72`).

## Correct
```ts
const PG_INT_MAX = 2_147_483_647;
const VALID_CURRENCIES = new Set(Intl.supportedValuesOf("currency"));
const amountCents = z.number().int().positive().max(PG_INT_MAX);
const currency = z.string().trim().toUpperCase().refine((c) => VALID_CURRENCIES.has(c));
const password = z.string().min(8).refine((v) => Buffer.byteLength(v, "utf8") <= 72);
```

## Incorrect
```ts
const amountCents = z.number().int().positive(); // 500 on int4 overflow
const currency = z.string().length(3);           // accepts "XYZ"
const password = z.string().min(8);              // bcrypt truncates >72 bytes
```
