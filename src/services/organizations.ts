import { and, eq } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/db";
import { organizationMembers, organizations } from "@/db/schema";
import { AppError } from "@/lib/errors";
import type { CreateOrganizationInput } from "@/lib/schemas";

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  contactEmail: string;
  website: string | null;
  createdAt: Date;
}

export async function isOrganizationMember(
  userId: string,
  organizationId: string,
  database: Database = defaultDb,
): Promise<boolean> {
  const [membership] = await database
    .select({ id: organizationMembers.id })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.organizationId, organizationId),
      ),
    )
    .limit(1);

  return Boolean(membership);
}

export async function assertOrganizationMember(
  userId: string,
  organizationId: string,
  database: Database = defaultDb,
): Promise<void> {
  const member = await isOrganizationMember(userId, organizationId, database);
  if (!member) {
    throw new AppError(
      "FORBIDDEN",
      "You are not a member of this organization",
    );
  }
}

export async function createOrganization(
  userId: string,
  input: CreateOrganizationInput,
  database: Database = defaultDb,
): Promise<OrganizationSummary> {
  const existing = await database
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.slug, input.slug))
    .limit(1);

  if (existing.length > 0) {
    throw new AppError("CONFLICT", "An organization with this slug already exists");
  }

  return database.transaction(async (tx) => {
    const [org] = await tx
      .insert(organizations)
      .values({
        name: input.name,
        slug: input.slug,
        description: input.description,
        contactEmail: input.contactEmail,
        website: input.website ?? null,
      })
      .returning({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        description: organizations.description,
        contactEmail: organizations.contactEmail,
        website: organizations.website,
        createdAt: organizations.createdAt,
      });

    if (!org) {
      throw new AppError("INTERNAL_ERROR", "Failed to create organization");
    }

    await tx.insert(organizationMembers).values({
      organizationId: org.id,
      userId,
      memberRole: "OWNER",
    });

    return org;
  });
}

export async function listMyOrganizations(
  userId: string,
  database: Database = defaultDb,
): Promise<Array<OrganizationSummary & { memberRole: "OWNER" | "ADMIN" }>> {
  return database
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      description: organizations.description,
      contactEmail: organizations.contactEmail,
      website: organizations.website,
      createdAt: organizations.createdAt,
      memberRole: organizationMembers.memberRole,
    })
    .from(organizationMembers)
    .innerJoin(
      organizations,
      eq(organizationMembers.organizationId, organizations.id),
    )
    .where(eq(organizationMembers.userId, userId));
}
