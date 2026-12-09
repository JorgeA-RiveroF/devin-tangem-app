import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { createOrganizationSchema } from "@/lib/schemas";
import { createOrganization } from "@/services/organizations";

export async function POST(request: Request) {
  try {
    const actor = requireRole(await requireAuth(), ["NGO_ADMIN"]);
    const body: unknown = await request.json();
    const input = createOrganizationSchema.parse(body);
    const organization = await createOrganization(actor.userId, input);
    return NextResponse.json({ organization }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
