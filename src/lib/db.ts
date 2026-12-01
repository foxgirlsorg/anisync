import { PrismaClient } from "@/generated/prisma";
import { createLogger } from "@/lib/logger";

const log = createLogger("db");

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  walEnabled?: boolean;
};

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

// SQLite only: WAL lets readers proceed while a writer holds the lock, which
// matters when the web server and the worker share one database file. The
// journal mode is persistent in the file, so this only needs to run once per
// process. Fire-and-forget: a failure is logged and the app keeps running.
const provider = (process.env.DB_PROVIDER || "sqlite").toLowerCase();
if (provider === "sqlite" && !globalForPrisma.walEnabled) {
  globalForPrisma.walEnabled = true;
  // PRAGMA journal_mode returns a row, so it must go through the $queryRaw family.
  prisma
    .$queryRawUnsafe("PRAGMA journal_mode=WAL")
    .catch((err: unknown) =>
      log.error("failed to enable SQLite WAL journal mode", {
        error: err instanceof Error ? err.message : String(err),
      }),
    );
}
