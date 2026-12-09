import { z } from "zod";
import {
  contributionTypeSchema,
  currencySchema,
  positivePgIntSchema,
} from "./common";

export const createNeedSchema = z
  .object({
    type: contributionTypeSchema,
    description: z.string().trim().min(1, "Description is required").max(500),
    targetQuantity: positivePgIntSchema.optional(),
    targetAmountCents: positivePgIntSchema.optional(),
    currency: currencySchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "MONEY") {
      if (data.targetAmountCents === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetAmountCents"],
          message: "targetAmountCents is required for MONEY needs",
        });
      }
      if (data.currency === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["currency"],
          message: "currency is required for MONEY needs",
        });
      }
      if (data.targetQuantity !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetQuantity"],
          message: "targetQuantity must not be set for MONEY needs",
        });
      }
    } else {
      if (data.targetQuantity === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetQuantity"],
          message: "targetQuantity is required for non-MONEY needs",
        });
      }
      if (data.targetAmountCents !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["targetAmountCents"],
          message: "targetAmountCents must not be set for non-MONEY needs",
        });
      }
      if (data.currency !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["currency"],
          message: "currency must not be set for non-MONEY needs",
        });
      }
    }
  });

export type CreateNeedInput = z.infer<typeof createNeedSchema>;
