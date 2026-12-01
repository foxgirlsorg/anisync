import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import {
  ADMIN_USER_SORTS,
  ADMIN_USERS_DEFAULT_PAGE_SIZE,
  ADMIN_USERS_MAX_PAGE_SIZE,
  listAdminUsers,
} from "@/lib/adminUsers";

const querySchema = z.object({
  q: z.string().trim().max(100).default(""),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(ADMIN_USERS_MAX_PAGE_SIZE).default(ADMIN_USERS_DEFAULT_PAGE_SIZE),
  sort: z.enum(ADMIN_USER_SORTS).default("createdAt_desc"),
});

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid query parameters" }, { status: 400 });
    }
    const result = await listAdminUsers({ ...parsed.data, actorId: admin.id });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
