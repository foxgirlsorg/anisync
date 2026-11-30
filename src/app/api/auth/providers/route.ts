import { NextResponse } from "next/server";
import { configuredLoginServices } from "@/lib/settings";
import { handleApiError } from "@/lib/apiError";

/** Public: which OAuth sign-in providers the admin has configured. Ids only. AniLiberty is never a login provider. */
export async function GET() {
  try {
    const providers = await configuredLoginServices();
    return NextResponse.json({ providers }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return handleApiError(err);
  }
}
