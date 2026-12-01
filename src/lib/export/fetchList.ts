import type { ServiceConnection } from "@/generated/prisma";
import { getShikimoriCredentials } from "@/lib/settings";
import { getFreshAccessToken } from "@/lib/providers/connection";
import type { NormalizedEntry } from "@/lib/providers/types";
import * as mal from "@/lib/providers/mal";
import * as anilist from "@/lib/providers/anilist";
import * as shikimori from "@/lib/providers/shikimori";
import { getCollectionRead } from "@/lib/providers/aniliberty";
import { loadCatalogIndex } from "@/lib/providers/anilibertyIndex";
import { buildAnilibertySourceEntries } from "@/lib/sync/rules";
import { entriesForKind, type ExportKind } from "@/lib/export/types";

/**
 * Reads one kind of list from a connected service for export. Delegates to the same provider
 * fetch functions the sync engine uses; only the per-service dispatch lives here.
 * Entries come back in the unified NormalizedEntry shape, so the export builders never see a provider type.
 */
export async function fetchServiceList(conn: ServiceConnection, kind: ExportKind): Promise<NormalizedEntry[]> {
  const service = conn.service;

  if (service === "MAL") {
    const token = await getFreshAccessToken(conn.userId, "MAL");
    return kind === "anime" ? mal.fetchAnimeList(token) : mal.fetchMangaList(token);
  }

  if (service === "ANILIST") {
    const token = await getFreshAccessToken(conn.userId, "ANILIST");
    const userId = Number(conn.externalUserId);
    return kind === "anime" ? anilist.fetchAnimeList(token, userId) : anilist.fetchMangaList(token, userId);
  }

  if (service === "SHIKIMORI") {
    const token = await getFreshAccessToken(conn.userId, "SHIKIMORI");
    const creds = await getShikimoriCredentials();
    if (!creds) throw new Error("Shikimori credentials are not configured");
    const userId = conn.externalUserId!;
    return kind === "anime"
      ? shikimori.fetchAnimeList(token, userId, creds.appName)
      : shikimori.fetchMangaList(token, userId, creds.appName);
  }

  if (service === "ANILIBERTY") {
    // AniLiberty collections hold anime releases only, and no progress or dates. Ratings are not read,
    // so scores come back unknown and the export leaves them unrated instead of guessing.
    if (kind !== "anime") return [];
    const token = await getFreshAccessToken(conn.userId, "ANILIBERTY");
    const [index, read] = await Promise.all([loadCatalogIndex(), getCollectionRead(token)]);
    return entriesForKind(buildAnilibertySourceEntries(read.entries, index).entries, kind);
  }

  throw new Error(`Service ${service} does not hold lists`);
}
