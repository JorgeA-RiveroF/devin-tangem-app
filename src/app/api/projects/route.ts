import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { createProjectSchema, listProjectsQuerySchema } from "@/lib/schemas";
import { createProject, listPublicProjects } from "@/services/projects";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawQuery = Object.fromEntries(searchParams.entries());
    const query = listProjectsQuerySchema.parse(rawQuery);
    const result = await listPublicProjects(query);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = requireRole(await requireAuth(), ["NGO_ADMIN"]);
    const body: unknown = await request.json();
    const input = createProjectSchema.parse(body);
    const project = await createProject(actor.userId, input);
    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
