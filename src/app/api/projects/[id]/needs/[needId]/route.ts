import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { needParamSchema } from "@/lib/schemas";
import { deleteNeed } from "@/services/needs";

interface RouteContext {
  params: Promise<{ id: string; needId: string }>;
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id, needId } = needParamSchema.parse(await context.params);
    const actor = requireRole(await requireAuth(), ["NGO_ADMIN"]);
    await deleteNeed(actor.userId, id, needId);
    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
