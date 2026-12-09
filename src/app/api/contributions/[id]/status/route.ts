import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import {
  transitionContributionSchema,
  uuidParamSchema,
} from "@/lib/schemas";
import { transitionContributionStatus } from "@/services/contributions";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = uuidParamSchema.parse(await context.params);
    const actor = await requireAuth();
    const body: unknown = await request.json();
    const input = transitionContributionSchema.parse(body);
    const contribution = await transitionContributionStatus(
      actor,
      id,
      input.status,
    );
    return NextResponse.json({ contribution }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
