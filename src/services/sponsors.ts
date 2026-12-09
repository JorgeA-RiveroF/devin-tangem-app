import { eq } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/db";
import { sponsorProfiles } from "@/db/schema";
import { AppError } from "@/lib/errors";
import type { UpsertSponsorProfileInput } from "@/lib/schemas";

export interface SponsorProfileDto {
  id: string;
  userId: string;
  companyName: string;
  website: string | null;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

export async function upsertSponsorProfile(
  userId: string,
  input: UpsertSponsorProfileInput,
  database: Database = defaultDb,
): Promise<SponsorProfileDto> {
  const now = new Date();
  const [profile] = await database
    .insert(sponsorProfiles)
    .values({
      userId,
      companyName: input.companyName,
      website: input.website ?? null,
      description: input.description,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: sponsorProfiles.userId,
      set: {
        companyName: input.companyName,
        website: input.website ?? null,
        description: input.description,
        updatedAt: now,
      },
    })
    .returning({
      id: sponsorProfiles.id,
      userId: sponsorProfiles.userId,
      companyName: sponsorProfiles.companyName,
      website: sponsorProfiles.website,
      description: sponsorProfiles.description,
      createdAt: sponsorProfiles.createdAt,
      updatedAt: sponsorProfiles.updatedAt,
    });

  if (!profile) {
    throw new AppError("INTERNAL_ERROR", "Failed to save sponsor profile");
  }

  return profile;
}

export async function getSponsorProfile(
  userId: string,
  database: Database = defaultDb,
): Promise<SponsorProfileDto | null> {
  const [profile] = await database
    .select({
      id: sponsorProfiles.id,
      userId: sponsorProfiles.userId,
      companyName: sponsorProfiles.companyName,
      website: sponsorProfiles.website,
      description: sponsorProfiles.description,
      createdAt: sponsorProfiles.createdAt,
      updatedAt: sponsorProfiles.updatedAt,
    })
    .from(sponsorProfiles)
    .where(eq(sponsorProfiles.userId, userId))
    .limit(1);

  return profile ?? null;
}
