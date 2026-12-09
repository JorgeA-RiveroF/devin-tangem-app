import { eq } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/db";
import {
  organizationMembers,
  organizations,
  sponsorProfiles,
  users,
  type UserRole,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/password";
import type { LoginInput, RegisterInput } from "@/lib/schemas";

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: Date;
}

export interface MeResult {
  user: PublicUser;
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    memberRole: "OWNER" | "ADMIN";
  }>;
  sponsorProfile: {
    id: string;
    companyName: string;
    website: string | null;
    description: string;
  } | null;
}

export async function registerUser(
  input: RegisterInput,
  database: Database = defaultDb,
): Promise<PublicUser> {
  const existing = await database
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (existing.length > 0) {
    throw new AppError("CONFLICT", "An account with this email already exists");
  }

  const passwordHash = await hashPassword(input.password);

  const [created] = await database
    .insert(users)
    .values({
      email: input.email,
      passwordHash,
      name: input.name,
      role: input.role,
    })
    .returning({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
    });

  if (!created) {
    throw new AppError("INTERNAL_ERROR", "Failed to create user");
  }

  return created;
}

export async function authenticateUser(
  input: LoginInput,
  database: Database = defaultDb,
): Promise<PublicUser | null> {
  const [found] = await database
    .select({
      id: users.id,
      email: users.email,
      passwordHash: users.passwordHash,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);

  if (!found) {
    return null;
  }

  const valid = await verifyPassword(input.password, found.passwordHash);
  if (!valid) {
    return null;
  }

  return {
    id: found.id,
    email: found.email,
    name: found.name,
    role: found.role,
    createdAt: found.createdAt,
  };
}

export async function getMe(
  userId: string,
  database: Database = defaultDb,
): Promise<MeResult> {
  const [user] = await database
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    throw new AppError("NOT_FOUND", "User not found");
  }

  const userOrgs =
    user.role === "NGO_ADMIN"
      ? await database
          .select({
            id: organizations.id,
            name: organizations.name,
            slug: organizations.slug,
            memberRole: organizationMembers.memberRole,
          })
          .from(organizationMembers)
          .innerJoin(
            organizations,
            eq(organizationMembers.organizationId, organizations.id),
          )
          .where(eq(organizationMembers.userId, userId))
      : [];

  const [profile] =
    user.role === "SPONSOR"
      ? await database
          .select({
            id: sponsorProfiles.id,
            companyName: sponsorProfiles.companyName,
            website: sponsorProfiles.website,
            description: sponsorProfiles.description,
          })
          .from(sponsorProfiles)
          .where(eq(sponsorProfiles.userId, userId))
          .limit(1)
      : [];

  return {
    user,
    organizations: userOrgs,
    sponsorProfile: profile ?? null,
  };
}
