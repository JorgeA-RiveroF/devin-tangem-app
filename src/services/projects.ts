import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/db";
import {
  contributions,
  needs,
  organizations,
  projects,
  type ContributionStatus,
  type ProjectStatus,
  type ProjectType,
} from "@/db/schema";
import type { SessionActor } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import type {
  CreateProjectInput,
  ListProjectsQuery,
  UpdateProjectInput,
} from "@/lib/schemas";
import { computeNeedProgress, type NeedWithProgress } from "@/services/needs";
import {
  assertOrganizationMember,
  isOrganizationMember,
} from "@/services/organizations";

export interface PublicProjectOrganization {
  id: string;
  name: string;
  slug: string;
}

export interface ProjectSummaryDto {
  id: string;
  organizationId: string;
  organization: PublicProjectOrganization;
  type: ProjectType;
  status: ProjectStatus;
  title: string;
  description: string;
  location: string;
  startsAt: Date | null;
  endsAt: Date | null;
  createdAt: Date;
  needs: NeedWithProgress[];
}

export interface ProjectDetailDto extends ProjectSummaryDto {
  contributionCounts: Record<ContributionStatus, number>;
}

export interface PaginatedProjectsDto {
  items: ProjectSummaryDto[];
  page: number;
  limit: number;
  total: number;
}

async function attachNeedsWithProgress(
  projectIds: string[],
  database: Database,
): Promise<Map<string, NeedWithProgress[]>> {
  const result = new Map<string, NeedWithProgress[]>();
  if (projectIds.length === 0) {
    return result;
  }

  const needRows = await database
    .select({
      id: needs.id,
      projectId: needs.projectId,
      type: needs.type,
      description: needs.description,
      targetQuantity: needs.targetQuantity,
      targetAmountCents: needs.targetAmountCents,
      currency: needs.currency,
    })
    .from(needs)
    .where(inArray(needs.projectId, projectIds));

  const needIds = needRows.map((n) => n.id);
  const contributionRows =
    needIds.length > 0
      ? await database
          .select({
            needId: contributions.needId,
            status: contributions.status,
            quantity: contributions.quantity,
            amountCents: contributions.amountCents,
          })
          .from(contributions)
          .where(inArray(contributions.needId, needIds))
      : [];

  const contribsByNeed = new Map<
    string,
    Array<{
      status: ContributionStatus;
      quantity: number | null;
      amountCents: number | null;
    }>
  >();

  for (const row of contributionRows) {
    if (!row.needId) continue;
    const list = contribsByNeed.get(row.needId) ?? [];
    list.push({
      status: row.status,
      quantity: row.quantity,
      amountCents: row.amountCents,
    });
    contribsByNeed.set(row.needId, list);
  }

  for (const need of needRows) {
    const list = result.get(need.projectId) ?? [];
    list.push({
      ...need,
      progress: computeNeedProgress(need, contribsByNeed.get(need.id) ?? []),
    });
    result.set(need.projectId, list);
  }

  return result;
}

export async function listPublicProjects(
  query: ListProjectsQuery,
  database: Database = defaultDb,
): Promise<PaginatedProjectsDto> {
  const conditions = [eq(projects.status, "PUBLISHED")];

  if (query.type) {
    conditions.push(eq(projects.type, query.type));
  }

  if (query.q && query.q.length > 0) {
    const pattern = `%${query.q}%`;
    const searchCondition = or(
      ilike(projects.title, pattern),
      ilike(projects.description, pattern),
      ilike(projects.location, pattern),
    );
    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  if (query.contributionType) {
    const matchingNeeds = await database
      .select({ projectId: needs.projectId })
      .from(needs)
      .where(eq(needs.type, query.contributionType));

    const matchingProjectIds = Array.from(
      new Set(matchingNeeds.map((n) => n.projectId)),
    );
    if (matchingProjectIds.length === 0) {
      return {
        items: [],
        page: query.page,
        limit: query.limit,
        total: 0,
      };
    }
    conditions.push(inArray(projects.id, matchingProjectIds));
  }

  const whereClause = and(...conditions);

  const [countRow] = await database
    .select({ count: sql<number>`count(*)::int` })
    .from(projects)
    .where(whereClause);

  const total = countRow?.count ?? 0;
  const offset = (query.page - 1) * query.limit;

  const rows = await database
    .select({
      id: projects.id,
      organizationId: projects.organizationId,
      type: projects.type,
      status: projects.status,
      title: projects.title,
      description: projects.description,
      location: projects.location,
      startsAt: projects.startsAt,
      endsAt: projects.endsAt,
      createdAt: projects.createdAt,
      orgName: organizations.name,
      orgSlug: organizations.slug,
    })
    .from(projects)
    .innerJoin(organizations, eq(projects.organizationId, organizations.id))
    .where(whereClause)
    .orderBy(desc(projects.createdAt))
    .limit(query.limit)
    .offset(offset);

  const needsMap = await attachNeedsWithProgress(
    rows.map((r) => r.id),
    database,
  );

  return {
    items: rows.map((row) => ({
      id: row.id,
      organizationId: row.organizationId,
      organization: {
        id: row.organizationId,
        name: row.orgName,
        slug: row.orgSlug,
      },
      type: row.type,
      status: row.status,
      title: row.title,
      description: row.description,
      location: row.location,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      createdAt: row.createdAt,
      needs: needsMap.get(row.id) ?? [],
    })),
    page: query.page,
    limit: query.limit,
    total,
  };
}

export async function createProject(
  userId: string,
  input: CreateProjectInput,
  database: Database = defaultDb,
): Promise<ProjectSummaryDto> {
  await assertOrganizationMember(userId, input.organizationId, database);

  return database.transaction(async (tx) => {
    const [org] = await tx
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
      })
      .from(organizations)
      .where(eq(organizations.id, input.organizationId))
      .limit(1);

    if (!org) {
      throw new AppError("NOT_FOUND", "Organization not found");
    }

    const [created] = await tx
      .insert(projects)
      .values({
        organizationId: input.organizationId,
        type: input.type,
        status: input.status,
        title: input.title,
        description: input.description,
        location: input.location,
        startsAt: input.startsAt ? new Date(input.startsAt) : null,
        endsAt: input.endsAt ? new Date(input.endsAt) : null,
      })
      .returning({
        id: projects.id,
        organizationId: projects.organizationId,
        type: projects.type,
        status: projects.status,
        title: projects.title,
        description: projects.description,
        location: projects.location,
        startsAt: projects.startsAt,
        endsAt: projects.endsAt,
        createdAt: projects.createdAt,
      });

    if (!created) {
      throw new AppError("INTERNAL_ERROR", "Failed to create project");
    }

    const insertedNeeds =
      input.needs.length > 0
        ? await tx
            .insert(needs)
            .values(
              input.needs.map((need) => ({
                projectId: created.id,
                type: need.type,
                description: need.description,
                targetQuantity:
                  need.type === "MONEY" ? null : (need.targetQuantity ?? null),
                targetAmountCents:
                  need.type === "MONEY" ? (need.targetAmountCents ?? null) : null,
                currency: need.type === "MONEY" ? (need.currency ?? null) : null,
              })),
            )
            .returning({
              id: needs.id,
              projectId: needs.projectId,
              type: needs.type,
              description: needs.description,
              targetQuantity: needs.targetQuantity,
              targetAmountCents: needs.targetAmountCents,
              currency: needs.currency,
            })
        : [];

    return {
      ...created,
      organization: org,
      needs: insertedNeeds.map((need) => ({
        ...need,
        progress: computeNeedProgress(need, []),
      })),
    };
  });
}

export async function getProjectById(
  projectId: string,
  actor: SessionActor | null,
  database: Database = defaultDb,
): Promise<ProjectDetailDto> {
  const [row] = await database
    .select({
      id: projects.id,
      organizationId: projects.organizationId,
      type: projects.type,
      status: projects.status,
      title: projects.title,
      description: projects.description,
      location: projects.location,
      startsAt: projects.startsAt,
      endsAt: projects.endsAt,
      createdAt: projects.createdAt,
      orgName: organizations.name,
      orgSlug: organizations.slug,
    })
    .from(projects)
    .innerJoin(organizations, eq(projects.organizationId, organizations.id))
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!row) {
    throw new AppError("NOT_FOUND", "Project not found");
  }

  if (row.status !== "PUBLISHED") {
    const canViewUnpublished =
      actor !== null &&
      actor.role === "NGO_ADMIN" &&
      (await isOrganizationMember(actor.userId, row.organizationId, database));

    if (!canViewUnpublished) {
      throw new AppError("NOT_FOUND", "Project not found");
    }
  }

  const needsMap = await attachNeedsWithProgress([row.id], database);

  const statusRows = await database
    .select({ status: contributions.status })
    .from(contributions)
    .where(eq(contributions.projectId, row.id));

  const contributionCounts: Record<ContributionStatus, number> = {
    OFFERED: 0,
    ACCEPTED: 0,
    REJECTED: 0,
    CANCELLED: 0,
    FULFILLED: 0,
  };

  for (const entry of statusRows) {
    contributionCounts[entry.status] += 1;
  }

  return {
    id: row.id,
    organizationId: row.organizationId,
    organization: {
      id: row.organizationId,
      name: row.orgName,
      slug: row.orgSlug,
    },
    type: row.type,
    status: row.status,
    title: row.title,
    description: row.description,
    location: row.location,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    createdAt: row.createdAt,
    needs: needsMap.get(row.id) ?? [],
    contributionCounts,
  };
}

export async function updateProject(
  userId: string,
  projectId: string,
  input: UpdateProjectInput,
  database: Database = defaultDb,
): Promise<ProjectSummaryDto> {
  const [existing] = await database
    .select({
      id: projects.id,
      organizationId: projects.organizationId,
      startsAt: projects.startsAt,
      endsAt: projects.endsAt,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Project not found");
  }

  await assertOrganizationMember(userId, existing.organizationId, database);

  const nextStartsAt =
    input.startsAt === undefined
      ? existing.startsAt
      : input.startsAt === null
        ? null
        : new Date(input.startsAt);
  const nextEndsAt =
    input.endsAt === undefined
      ? existing.endsAt
      : input.endsAt === null
        ? null
        : new Date(input.endsAt);

  if (nextStartsAt && nextEndsAt && nextEndsAt < nextStartsAt) {
    throw new AppError(
      "VALIDATION_ERROR",
      "endsAt must be on or after startsAt",
    );
  }

  const [updated] = await database
    .update(projects)
    .set({
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.startsAt !== undefined ? { startsAt: nextStartsAt } : {}),
      ...(input.endsAt !== undefined ? { endsAt: nextEndsAt } : {}),
      updatedAt: new Date(),
    })
    .where(eq(projects.id, projectId))
    .returning({
      id: projects.id,
      organizationId: projects.organizationId,
      type: projects.type,
      status: projects.status,
      title: projects.title,
      description: projects.description,
      location: projects.location,
      startsAt: projects.startsAt,
      endsAt: projects.endsAt,
      createdAt: projects.createdAt,
    });

  if (!updated) {
    throw new AppError("INTERNAL_ERROR", "Failed to update project");
  }

  const [org] = await database
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
    })
    .from(organizations)
    .where(eq(organizations.id, updated.organizationId))
    .limit(1);

  const needsMap = await attachNeedsWithProgress([updated.id], database);

  return {
    ...updated,
    organization: org ?? {
      id: updated.organizationId,
      name: "",
      slug: "",
    },
    needs: needsMap.get(updated.id) ?? [],
  };
}
