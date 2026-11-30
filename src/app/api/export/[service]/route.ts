import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isSyncService } from "@/lib/constants";
import { handleApiError } from "@/lib/apiError";
import { createRateLimiter } from "@/lib/rateLimit";
import { fetchServiceList } from "@/lib/export/fetchList";
import { malXmlChunks } from "@/lib/export/malXml";
import { jsonExportChunks } from "@/lib/export/json";
import { isExportFormat, isExportKind, type ExportFormat, type ExportKind } from "@/lib/export/types";

// Each export calls the external service's API, so keep this well below the sync cadence.
// Per-process limit (see src/lib/rateLimit.ts).
const exportLimiter = createRateLimiter({ limit: 10, windowMs: 10 * 60_000 });

const CONTENT_TYPES: Record<ExportFormat, string> = {
  xml: "application/xml; charset=utf-8",
  json: "application/json; charset=utf-8",
};

/** Streams generated text pieces as UTF-8 without building the whole file in memory first. */
function streamParts(parts: Iterable<string>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const iterator = parts[Symbol.iterator]();
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = iterator.next();
      if (next.done) controller.close();
      else controller.enqueue(encoder.encode(next.value));
    },
    cancel() {
      iterator.return?.();
    },
  });
}

function filenameFor(service: string, kind: ExportKind, format: ExportFormat, when: Date): string {
  const date = when.toISOString().slice(0, 10);
  return `anisync-${service.toLowerCase()}-${kind}-${date}.${format}`;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ service: string }> }) {
  try {
    const user = await requireUser();

    const decision = exportLimiter.consume(`user:${user.id}`);
    if (!decision.allowed) {
      return NextResponse.json(
        { error: "rateLimited" },
        { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds) } }
      );
    }

    const { service } = await params;
    if (!isSyncService(service)) {
      return NextResponse.json({ error: "Unknown service" }, { status: 400 });
    }

    const kindParam = req.nextUrl.searchParams.get("kind");
    const formatParam = req.nextUrl.searchParams.get("format");
    if (!isExportKind(kindParam) || !isExportFormat(formatParam)) {
      return NextResponse.json({ error: "invalidInput" }, { status: 400 });
    }
    const kind: ExportKind = kindParam;
    const format: ExportFormat = formatParam;

    // Only services this user has linked. Lookup is scoped to the signed-in user.
    const conn = await prisma.serviceConnection.findUnique({
      where: { userId_service: { userId: user.id, service } },
    });
    if (!conn) {
      return NextResponse.json({ error: "notConnected" }, { status: 404 });
    }

    // Fetch before writing headers, so a provider failure still returns a normal JSON error.
    const entries = await fetchServiceList(conn, kind);
    const exportedAt = new Date();
    const input = { entries, kind, username: conn.externalUsername ?? null };

    const parts =
      format === "xml"
        ? malXmlChunks(input)
        : jsonExportChunks({ ...input, service, exportedAt });

    return new Response(streamParts(parts), {
      status: 200,
      headers: {
        "Content-Type": CONTENT_TYPES[format],
        "Content-Disposition": `attachment; filename="${filenameFor(service, kind, format, exportedAt)}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
