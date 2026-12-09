import { NextResponse } from "next/server";
import { requireAuth, requireRole } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { upsertSponsorProfileSchema } from "@/lib/schemas";
import { upsertSponsorProfile } from "@/services/sponsors";

export async function PUT(request: Request) {
  try {
    const actor = requireRole(await requireAuth(), ["SPONSOR"]);
    const body: unknown = await request.json();
    const input = upsertSponsorProfileSchema.parse(body);
    const sponsorProfile = await upsertSponsorProfile(actor.userId, input);
    return NextResponse.json({ sponsorProfile }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
