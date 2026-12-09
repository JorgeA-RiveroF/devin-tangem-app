import { and, desc, eq } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/db";
import {
  contributions,
  needs,
  projects,
  sponsorProfiles,
  users,
  type ContributionStatus,
  type ContributionType,
  type UserRole,
} from "@/db/schema";
import type { SessionActor } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import type {
  CreateContributionInput,
  ListContributionsQuery,
} from "@/lib/schemas";
import { computeNeedProgress } from "@/services/needs";
import {
  assertOrganizationMember,
  isOrganizationMember,
} from "@/services/organizations";

export type TransitionActorRole = "NGO_ADMIN" | "CONTRIBUTOR";

const ALLOWED_TRANSITIONS: Record<
  ContributionStatus,
  Partial<Record<ContributionStatus, TransitionActorRole>>
> = {
  OFFERED: {
    ACCEPTED: "NGO_ADMIN",
    REJECTED: "NGO_ADMIN",
    CANCELLED: "CONTRIBUTOR",
  },
  ACCEPTED: {
    FULFILLED: "NGO_ADMIN",
    CANCELLED: "CONTRIBUTOR",
  },
  REJECTED: {},
  CANCELLED: {},
  FULFILLED: {},
};

/**
 * Pure state-machine guard for contribution lifecycle transitions.
 * - Valid edges: OFFERED -> ACCEPTED | REJECTED | CANCELLED; ACCEPTED -> FULFILLED | CANCELLED.
 * - Any other edge throws 409 INVALID_TRANSITION.
 * - Valid edge by the wrong actor throws 403 FORBIDDEN.
 */
export function assertValidContributionTransition(params: {
  from: ContributionStatus;
  to: ContributionStatus;
  actor: TransitionActorRole;
}): void {
  const requiredActor = ALLOWED_TRANSITIONS[params.from][params.to];

  if (!requiredActor) {
    throw new AppError(
      "INVALID_TRANSITION",
      `Cannot transition contribution from ${params.from} to ${params.to}`,
    );
  }

  if (requiredActor !== params.actor) {
    throw new AppError(
      "FORBIDDEN",
      `Only ${requiredActor} can transition contribution from ${params.from} to ${params.to}`,
    );
  }
}

export interface ContributionDto {
  id: string;
  projectId: string;
  needId: string | null;
  contributorId: string;
  type: ContributionType;
  status: ContributionStatus;
  quantity: number | null;
  amountCents: number | null;
  currency: string | null;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectContributionForNgoDto extends ContributionDto {
  contributor: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    companyName: string | null;
  };
}

export interface MyContributionDto extends ContributionDto {
  projectTitle: string;
  needDescription: string | null;
}

async function assertNeedCapacity(
  needId: string,
  offeredValue: number,
  database: Database,
  options: { lockNeed?: boolean } = {},
): Promise<void> {
  const baseQuery = database
    .select({
      id: needs.id,
      type: needs.type,
      targetQuantity: needs.targetQuantity,
      targetAmountCents: needs.targetAmountCents,
    })
    .from(needs)
    .where(eq(needs.id, needId));

  const [need] = options.lockNeed
    ? await baseQuery.for("update").limit(1)
    : await baseQuery.limit(1);

  if (!need) {
    throw new AppError("NOT_FOUND", "Need not found");
  }

  const existingContribs = await database
    .select({
      status: contributions.status,
      quantity: contributions.quantity,
      amountCents: contributions.amountCents,
    })
    .from(contributions)
    .where(eq(contributions.needId, needId));

  const progress = computeNeedProgress(need, existingContribs);

  if (progress.remaining <= 0) {
    throw new AppError("NEED_ALREADY_COVERED", "This need is already covered");
  }

  if (offeredValue > progress.remaining) {
    throw new AppError(
      "EXCEEDS_REMAINING",
      `Contribution exceeds remaining need target (${progress.remaining} remaining)`,
    );
  }
}

export async function createContribution(
  contributorId: string,
  projectId: string,
  input: CreateContributionInput,
  database: Database = defaultDb,
): Promise<ContributionDto> {
  const [project] = await database
    .select({ id: projects.id, status: projects.status })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", "Project not found");
  }

  if (project.status !== "PUBLISHED") {
    throw new AppError(
      "NEED_ALREADY_COVERED",
      "This project is not currently accepting contributions",
    );
  }

  const needId = input.needId ?? null;

  if (needId !== null) {
    const [need] = await database
      .select({
        id: needs.id,
        projectId: needs.projectId,
        type: needs.type,
        currency: needs.currency,
      })
      .from(needs)
      .where(and(eq(needs.id, needId), eq(needs.projectId, projectId)))
      .limit(1);

    if (!need) {
      throw new AppError("NOT_FOUND", "Need not found for this project");
    }

    if (need.type !== input.type) {
      throw new AppError(
        "VALIDATION_ERROR",
        `Contribution type ${input.type} does not match need type ${need.type}`,
      );
    }

    if (input.type === "MONEY" && need.currency !== input.currency) {
      throw new AppError(
        "VALIDATION_ERROR",
        `Contribution currency ${input.currency} does not match need currency ${need.currency}`,
      );
    }

    const offeredValue =
      input.type === "MONEY" ? (input.amountCents ?? 0) : (input.quantity ?? 0);
    await assertNeedCapacity(needId, offeredValue, database);
  }

  const [created] = await database
    .insert(contributions)
    .values({
      projectId,
      needId,
      contributorId,
      type: input.type,
      status: "OFFERED",
      quantity: input.type === "MONEY" ? null : (input.quantity ?? null),
      amountCents: input.type === "MONEY" ? (input.amountCents ?? null) : null,
      currency: input.type === "MONEY" ? (input.currency ?? null) : null,
      notes: input.notes,
    })
    .returning({
      id: contributions.id,
      projectId: contributions.projectId,
      needId: contributions.needId,
      contributorId: contributions.contributorId,
      type: contributions.type,
      status: contributions.status,
      quantity: contributions.quantity,
      amountCents: contributions.amountCents,
      currency: contributions.currency,
      notes: contributions.notes,
      createdAt: contributions.createdAt,
      updatedAt: contributions.updatedAt,
    });

  if (!created) {
    throw new AppError("INTERNAL_ERROR", "Failed to create contribution");
  }

  return created;
}

export async function listProjectContributions(
  ngoAdminUserId: string,
  projectId: string,
  query: ListContributionsQuery,
  database: Database = defaultDb,
): Promise<ProjectContributionForNgoDto[]> {
  const [project] = await database
    .select({ id: projects.id, organizationId: projects.organizationId })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", "Project not found");
  }

  await assertOrganizationMember(
    ngoAdminUserId,
    project.organizationId,
    database,
  );

  const conditions = [eq(contributions.projectId, projectId)];
  if (query.status) {
    conditions.push(eq(contributions.status, query.status));
  }
  if (query.type) {
    conditions.push(eq(contributions.type, query.type));
  }

  const rows = await database
    .select({
      id: contributions.id,
      projectId: contributions.projectId,
      needId: contributions.needId,
      contributorId: contributions.contributorId,
      type: contributions.type,
      status: contributions.status,
      quantity: contributions.quantity,
      amountCents: contributions.amountCents,
      currency: contributions.currency,
      notes: contributions.notes,
      createdAt: contributions.createdAt,
      updatedAt: contributions.updatedAt,
      contributorName: users.name,
      contributorEmail: users.email,
      contributorRole: users.role,
      companyName: sponsorProfiles.companyName,
    })
    .from(contributions)
    .innerJoin(users, eq(contributions.contributorId, users.id))
    .leftJoin(sponsorProfiles, eq(users.id, sponsorProfiles.userId))
    .where(and(...conditions))
    .orderBy(desc(contributions.createdAt));

  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    needId: row.needId,
    contributorId: row.contributorId,
    type: row.type,
    status: row.status,
    quantity: row.quantity,
    amountCents: row.amountCents,
    currency: row.currency,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    contributor: {
      id: row.contributorId,
      name: row.contributorName,
      email: row.contributorEmail,
      role: row.contributorRole,
      companyName: row.companyName ?? null,
    },
  }));
}

export async function listMyContributions(
  contributorId: string,
  query: ListContributionsQuery,
  database: Database = defaultDb,
): Promise<MyContributionDto[]> {
  const conditions = [eq(contributions.contributorId, contributorId)];
  if (query.status) {
    conditions.push(eq(contributions.status, query.status));
  }
  if (query.type) {
    conditions.push(eq(contributions.type, query.type));
  }

  const rows = await database
    .select({
      id: contributions.id,
      projectId: contributions.projectId,
      needId: contributions.needId,
      contributorId: contributions.contributorId,
      type: contributions.type,
      status: contributions.status,
      quantity: contributions.quantity,
      amountCents: contributions.amountCents,
      currency: contributions.currency,
      notes: contributions.notes,
      createdAt: contributions.createdAt,
      updatedAt: contributions.updatedAt,
      projectTitle: projects.title,
      needDescription: needs.description,
    })
    .from(contributions)
    .innerJoin(projects, eq(contributions.projectId, projects.id))
    .leftJoin(needs, eq(contributions.needId, needs.id))
    .where(and(...conditions))
    .orderBy(desc(contributions.createdAt));

  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    needId: row.needId,
    contributorId: row.contributorId,
    type: row.type,
    status: row.status,
    quantity: row.quantity,
    amountCents: row.amountCents,
    currency: row.currency,
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    projectTitle: row.projectTitle,
    needDescription: row.needDescription ?? null,
  }));
}

export async function transitionContributionStatus(
  actor: SessionActor,
  contributionId: string,
  targetStatus: ContributionStatus,
  database: Database = defaultDb,
): Promise<ContributionDto> {
  if (!actor.role) {
    throw new AppError("FORBIDDEN", "User does not have an assigned role");
  }

  return database.transaction(async (tx) => {
    const [lockedContribution] = await tx
      .select({
        id: contributions.id,
        projectId: contributions.projectId,
        needId: contributions.needId,
        contributorId: contributions.contributorId,
        type: contributions.type,
        status: contributions.status,
        quantity: contributions.quantity,
        amountCents: contributions.amountCents,
        currency: contributions.currency,
        notes: contributions.notes,
      })
      .from(contributions)
      .where(eq(contributions.id, contributionId))
      .for("update")
      .limit(1);

    if (!lockedContribution) {
      throw new AppError("NOT_FOUND", "Contribution not found");
    }

    const [project] = await tx
      .select({
        organizationId: projects.organizationId,
        status: projects.status,
      })
      .from(projects)
      .where(eq(projects.id, lockedContribution.projectId))
      .limit(1);

    if (!project) {
      throw new AppError("NOT_FOUND", "Project not found");
    }

    const isOwningNgoAdmin =
      actor.role === "NGO_ADMIN" &&
      (await isOrganizationMember(actor.userId, project.organizationId, tx));
    const isContributor = lockedContribution.contributorId === actor.userId;

    if (!isOwningNgoAdmin && !isContributor) {
      throw new AppError(
        "FORBIDDEN",
        "You do not have permission to update this contribution",
      );
    }

    const actorRole: TransitionActorRole = isOwningNgoAdmin
      ? "NGO_ADMIN"
      : "CONTRIBUTOR";

    assertValidContributionTransition({
      from: lockedContribution.status,
      to: targetStatus,
      actor: actorRole,
    });

    if (targetStatus === "ACCEPTED" && lockedContribution.needId !== null) {
      if (project.status !== "PUBLISHED") {
        throw new AppError(
          "NEED_ALREADY_COVERED",
          "Cannot accept contributions on an unpublished or closed project",
        );
      }
      const offeredValue =
        lockedContribution.type === "MONEY"
          ? (lockedContribution.amountCents ?? 0)
          : (lockedContribution.quantity ?? 0);
      await assertNeedCapacity(lockedContribution.needId, offeredValue, tx, {
        lockNeed: true,
      });
    }

    const [updated] = await tx
      .update(contributions)
      .set({
        status: targetStatus,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(contributions.id, contributionId),
          eq(contributions.status, lockedContribution.status),
        ),
      )
      .returning({
        id: contributions.id,
        projectId: contributions.projectId,
        needId: contributions.needId,
        contributorId: contributions.contributorId,
        type: contributions.type,
        status: contributions.status,
        quantity: contributions.quantity,
        amountCents: contributions.amountCents,
        currency: contributions.currency,
        notes: contributions.notes,
        createdAt: contributions.createdAt,
        updatedAt: contributions.updatedAt,
      });

    if (!updated) {
      throw new AppError(
        "INVALID_TRANSITION",
        "Contribution status changed concurrently",
      );
    }

    return updated;
  });
}
