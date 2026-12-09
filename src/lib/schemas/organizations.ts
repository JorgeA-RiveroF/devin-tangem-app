import { z } from "zod";
import { optionalUrlSchema } from "./common";

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, "Organization name is required").max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must contain lowercase letters, numbers, and hyphens only",
    ),
  description: z.string().trim().max(2000).default(""),
  contactEmail: z
    .string()
    .trim()
    .email("Contact email must be valid")
    .toLowerCase(),
  website: optionalUrlSchema,
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
