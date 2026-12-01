import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SERVICES, ServiceId } from "@/lib/constants";
import { handleApiError } from "@/lib/apiError";
import { hasPasswordLogin } from "@/lib/accountValidation";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ service: string }> }) {
  try {
    const user = await requireUser();
    const { service } = await params;
    if (!SERVICES.includes(service as ServiceId)) {
      return NextResponse.json({ error: "Unknown service" }, { status: 400 });
    }

    // Without a password and email there is no password sign-in: keep at least one linked identity.
    if (!hasPasswordLogin(user)) {
      const target = await prisma.serviceConnection.findUnique({
        where: { userId_service: { userId: user.id, service } },
        select: { externalUserId: true },
      });
      if (target?.externalUserId) {
        const linked = await prisma.serviceConnection.count({
          where: { userId: user.id, externalUserId: { not: null } },
        });
        if (linked <= 1) {
          return NextResponse.json({ error: "lastLoginMethod" }, { status: 409 });
        }
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.serviceConnection.deleteMany({ where: { userId: user.id, service } });

      const config = await tx.syncConfig.findUnique({ where: { userId: user.id }, select: { id: true, sourceService: true } });
      if (config) {
        if (config.sourceService === service) {
          await tx.syncConfig.update({ where: { id: config.id }, data: { sourceService: null } });
        }
        await tx.syncDestinationConfig.deleteMany({ where: { syncConfigId: config.id, service } });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
