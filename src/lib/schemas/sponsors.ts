import { z } from "zod";
import { optionalUrlSchema } from "./common";

export const upsertSponsorProfileSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required").max(120),
  website: optionalUrlSchema,
  description: z.string().trim().max(2000).default(""),
});

export type UpsertSponsorProfileInput = z.infer<
  typeof upsertSponsorProfileSchema
>;
