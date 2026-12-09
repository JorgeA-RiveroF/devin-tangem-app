import { and, eq } from "drizzle-orm";
import { db as defaultDb, type Database } from "@/db";
import {
  needs,
  projects,
  type ContributionStatus,
  type ContributionType,
} from "@/db/schema";
import { AppError } from "@/lib/errors";
import type { CreateNeedInput } from "@/lib/schemas";
import { assertOrganizationMember } from "@/services/organizations";

export interface NeedProgress {
  target: number;
  committed: number;
  fulfilled: number;
  remaining: number;
  percentCovered: number;
  isCovered: boolean;
}

export interface NeedWithProgress {
  id: string;
  projectId: string;
  type: ContributionType;
  description: string;
  targetQuantity: number | null;
  targetAmountCents: number | null;
  currency: string | null;
  progress: NeedProgress;
}

export function computeNeedProgress(
  need: {
    type: ContributionType;
    targetQuantity: number | null;
    targetAmountCents: number | null;
  },
  contributionRows: ReadonlyArray<{
    status: ContributionStatus;
    quantity: number | null;
    amountCents: number | null;
  }>,
): NeedProgress {
  const target =
    need.type === "MONEY"
      ? (need.targetAmountCents ?? 0)
      : (need.targetQuantity ?? 0);

  let committed = 0;
  let fulfilled = 0;

  for (const row of contributionRows) {
    const value =
      need.type === "MONEY" ? (row.amountCents ?? 0) : (row.quantity ?? 0);
    if (row.status === "ACCEPTED" || row.status === "FULFILLED") {
      committed += value;
    }
    if (row.status === "FULFILLED") {
      fulfilled += value;
    }
  }

  const remaining = Math.max(0, target - committed);
  const percentCovered =
    target > 0 ? Math.min(100, Math.round((committed / target) * 100)) : 0;

  return {
    target,
    committed,
    fulfilled,
    remaining,
    percentCovered,
    isCovered: target > 0 && remaining === 0,
  };
}

export async function createNeed(
  userId: string,
  projectId: string,
  input: CreateNeedInput,
  database: Database = defaultDb,
): Promise<NeedWithProgress> {
  const [project] = await database
    .select({ id: projects.id, organizationId: projects.organizationId })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", "Project not found");
  }

  await assertOrganizationMember(userId, project.organizationId, database);

  const [created] = await database
    .insert(needs)
    .values({
      projectId,
      type: input.type,
      description: input.description,
      targetQuantity: input.type === "MONEY" ? null : (input.targetQuantity ?? null),
      targetAmountCents:
        input.type === "MONEY" ? (input.targetAmountCents ?? null) : null,
      currency: input.type === "MONEY" ? (input.currency ?? null) : null,
    })
    .returning({
      id: needs.id,
      projectId: needs.projectId,
      type: needs.type,
      description: needs.description,
      targetQuantity: needs.targetQuantity,
      targetAmountCents: needs.targetAmountCents,
      currency: needs.currency,
    });

  if (!created) {
    throw new AppError("INTERNAL_ERROR", "Failed to create need");
  }

  return {
    ...created,
    progress: computeNeedProgress(created, []),
  };
}

export async function deleteNeed(
  userId: string,
  projectId: string,
  needId: string,
  database: Database = defaultDb,
): Promise<void> {
  const [project] = await database
    .select({ id: projects.id, organizationId: projects.organizationId })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", "Project not found");
  }

  await assertOrganizationMember(userId, project.organizationId, database);

  const deleted = await database
    .delete(needs)
    .where(and(eq(needs.id, needId), eq(needs.projectId, projectId)))
    .returning({ id: needs.id });

  if (deleted.length === 0) {
    throw new AppError("NOT_FOUND", "Need not found");
  }
}
