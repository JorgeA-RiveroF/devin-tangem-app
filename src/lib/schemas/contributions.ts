import { z } from "zod";
import {
  contributionStatusSchema,
  contributionTypeSchema,
  currencySchema,
  positivePgIntSchema,
  uuidSchema,
} from "./common";

export const createContributionSchema = z
  .object({
    needId: uuidSchema.nullable().optional(),
    type: contributionTypeSchema,
    quantity: positivePgIntSchema.optional(),
    amountCents: positivePgIntSchema.optional(),
    currency: currencySchema.optional(),
    notes: z.string().trim().max(2000).default(""),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.type === "MONEY") {
      if (data.amountCents === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["amountCents"],
          message: "amountCents is required for MONEY pledges",
        });
      }
      if (data.currency === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["currency"],
          message: "currency is required for MONEY pledges",
        });
      }
      if (data.quantity !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["quantity"],
          message: "quantity must not be set for MONEY pledges",
        });
      }
    } else {
      if (data.quantity === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["quantity"],
          message: "quantity is required for non-MONEY contributions",
        });
      }
      if (data.amountCents !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["amountCents"],
          message: "amountCents must not be set for non-MONEY contributions",
        });
      }
      if (data.currency !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["currency"],
          message: "currency must not be set for non-MONEY contributions",
        });
      }
    }
  });

export const listContributionsQuerySchema = z.object({
  status: contributionStatusSchema.optional(),
  type: contributionTypeSchema.optional(),
});

export const transitionContributionSchema = z.object({
  status: z.enum(["ACCEPTED", "REJECTED", "CANCELLED", "FULFILLED"]),
});

export type CreateContributionInput = z.infer<typeof createContributionSchema>;
export type ListContributionsQuery = z.infer<typeof listContributionsQuerySchema>;
export type TransitionContributionInput = z.infer<
  typeof transitionContributionSchema
>;
