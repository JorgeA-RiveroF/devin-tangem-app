import { z } from "zod";
import {
  contributionTypeSchema,
  projectStatusSchema,
  projectTypeSchema,
  uuidSchema,
} from "./common";
import { createNeedSchema } from "./needs";

export const createProjectSchema = z
  .object({
    organizationId: uuidSchema,
    type: projectTypeSchema,
    status: projectStatusSchema.default("PUBLISHED"),
    title: z.string().trim().min(3, "Title must be at least 3 characters").max(160),
    description: z.string().trim().min(1, "Description is required").max(4000),
    location: z.string().trim().min(1, "Location is required").max(200),
    startsAt: z.string().datetime({ offset: true }).optional(),
    endsAt: z.string().datetime({ offset: true }).optional(),
    needs: z.array(createNeedSchema).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.startsAt && data.endsAt && new Date(data.endsAt) < new Date(data.startsAt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endsAt"],
        message: "endsAt must be on or after startsAt",
      });
    }
  });

export const updateProjectSchema = z
  .object({
    type: projectTypeSchema.optional(),
    status: projectStatusSchema.optional(),
    title: z.string().trim().min(3).max(160).optional(),
    description: z.string().trim().min(1).max(4000).optional(),
    location: z.string().trim().min(1).max(200).optional(),
    startsAt: z.string().datetime({ offset: true }).nullable().optional(),
    endsAt: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.startsAt &&
      data.endsAt &&
      new Date(data.endsAt) < new Date(data.startsAt)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endsAt"],
        message: "endsAt must be on or after startsAt",
      });
    }
  });

export const listProjectsQuerySchema = z.object({
  type: projectTypeSchema.optional(),
  contributionType: contributionTypeSchema.optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;
