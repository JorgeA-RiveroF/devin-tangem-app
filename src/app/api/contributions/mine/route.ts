import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { listContributionsQuerySchema } from "@/lib/schemas";
import { listMyContributions } from "@/services/contributions";

export async function GET(request: Request) {
  try {
    const actor = requireRole(await requireAuth(), ["SPONSOR", "DONOR"]);
    const { searchParams } = new URL(request.url);
    const query = listContributionsQuerySchema.parse(
      Object.fromEntries(searchParams.entries()),
    );
    const contributions = await listMyContributions(actor.userId, query);
    return NextResponse.json({ contributions }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
