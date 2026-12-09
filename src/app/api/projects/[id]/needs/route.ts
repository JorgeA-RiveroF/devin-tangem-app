import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { createNeedSchema, uuidParamSchema } from "@/lib/schemas";
import { createNeed } from "@/services/needs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { id } = uuidParamSchema.parse(await context.params);
    const actor = requireRole(await requireAuth(), ["NGO_ADMIN"]);
    const body: unknown = await request.json();
    const input = createNeedSchema.parse(body);
    const need = await createNeed(actor.userId, id, input);
    return NextResponse.json({ need }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
