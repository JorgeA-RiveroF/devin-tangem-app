import { NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { registerSchema } from "@/lib/schemas";
import { registerUser } from "@/services/auth";

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const input = registerSchema.parse(body);
    const user = await registerUser(input);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
