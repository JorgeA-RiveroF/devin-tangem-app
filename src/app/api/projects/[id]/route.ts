import { NextResponse } from "next/server";
import { getSessionActor, requireAuth, requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { updateProjectSchema, uuidParamSchema } from "@/lib/schemas";
import { getProjectById, updateProject } from "@/services/projects";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = uuidParamSchema.parse(await context.params);
    const actor = await getSessionActor();
    const project = await getProjectById(id, actor);
    return NextResponse.json({ project }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = uuidParamSchema.parse(await context.params);
    const actor = requireRole(await requireAuth(), ["NGO_ADMIN"]);
    const body: unknown = await request.json();
    const input = updateProjectSchema.parse(body);
    const project = await updateProject(actor.userId, id, input);
    return NextResponse.json({ project }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
