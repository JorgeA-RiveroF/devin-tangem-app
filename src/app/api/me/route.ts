import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { getMe } from "@/services/auth";

export async function GET() {
  try {
    const actor = await requireAuth();
    const data = await getMe(actor.userId);
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
