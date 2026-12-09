import { z } from "zod";

export const USER_ROLES = ["NGO_ADMIN", "SPONSOR", "DONOR"] as const;
export const PROJECT_TYPES = ["EVENT", "PROJECT"] as const;
export const PROJECT_STATUSES = ["DRAFT", "PUBLISHED", "CLOSED"] as const;
export const CONTRIBUTION_TYPES = [
  "MONEY",
  "SWAG",
  "SPEAKER",
  "IN_KIND",
  "VENUE",
  "CLASSES_TUTORING",
] as const;
export const CONTRIBUTION_STATUSES = [
  "OFFERED",
  "ACCEPTED",
  "REJECTED",
  "CANCELLED",
  "FULFILLED",
] as const;

export const userRoleSchema = z.enum(USER_ROLES);
export const projectTypeSchema = z.enum(PROJECT_TYPES);
export const projectStatusSchema = z.enum(PROJECT_STATUSES);
export const contributionTypeSchema = z.enum(CONTRIBUTION_TYPES);
export const contributionStatusSchema = z.enum(CONTRIBUTION_STATUSES);

export const uuidSchema = z.string().uuid("Must be a valid UUID");

export const uuidParamSchema = z.object({
  id: uuidSchema,
});

export const needParamSchema = z.object({
  id: uuidSchema,
  needId: uuidSchema,
});

export const PG_INT_MAX = 2_147_483_647;

export const positivePgIntSchema = z
  .number()
  .int()
  .positive()
  .max(PG_INT_MAX, `Must be at most ${PG_INT_MAX}`);

const VALID_ISO_4217_CURRENCIES = new Set(Intl.supportedValuesOf("currency"));

export const currencySchema = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter uppercase ISO 4217 code")
  .refine(
    (code) => VALID_ISO_4217_CURRENCIES.has(code),
    "Currency must be a valid ISO 4217 code",
  );

export const optionalUrlSchema = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .optional()
  .or(z.literal("").transform(() => undefined));
