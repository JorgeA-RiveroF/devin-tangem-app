import { z } from "zod";
import { userRoleSchema } from "./common";

export const registerSchema = z.object({
  email: z.string().trim().email("Must be a valid email").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password must be at most 72 UTF-8 bytes",
    ),
  name: z.string().trim().min(1, "Name is required").max(120),
  role: userRoleSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().email("Must be a valid email").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
