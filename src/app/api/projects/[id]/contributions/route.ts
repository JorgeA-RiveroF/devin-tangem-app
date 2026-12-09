import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import {
  createContributionSchema,
  listContributionsQuerySchema,
  uuidParamSchema,
} from "@/lib/schemas";
import {
  createContribution,
  listProjectContributions,
} from "@/services/contributions";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const { id } = uuidParamSchema.parse(await context.params);
    const actor = requireRole(await requireAuth(), ["NGO_ADMIN"]);
    const { searchParams } = new URL(request.url);
    const query = listContributionsQuerySchema.parse(
      Object.fromEntries(searchParams.entries()),
    );
    const contributions = await listProjectContributions(
      actor.userId,
      id,
      query,
    );
    return NextResponse.json({ contributions }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = uuidParamSchema.parse(await context.params);
    const actor = requireRole(await requireAuth(), ["SPONSOR", "DONOR"]);
    const body: unknown = await request.json();
    const input = createContributionSchema.parse(body);
    const contribution = await createContribution(actor.userId, id, input);
    return NextResponse.json({ contribution }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
