import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { listMyOrganizations } from "@/services/organizations";

export async function GET() {
  try {
    const actor = requireRole(await requireAuth(), ["NGO_ADMIN"]);
    const organizations = await listMyOrganizations(actor.userId);
    return NextResponse.json({ organizations }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
