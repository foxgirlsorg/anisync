import { NextResponse } from "next/server";
import { configuredServices } from "@/lib/settings";
import { handleApiError } from "@/lib/apiError";

/** Public: which OAuth sign-in providers the admin has configured. Ids only. */
export async function GET() {
  try {
    const providers = await configuredServices();
    return NextResponse.json({ providers }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err);
  }
}
