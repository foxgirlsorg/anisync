import { test } from "node:test";
import assert from "node:assert/strict";
import type { NormalizedEntry } from "@/lib/providers/types";
import { buildMalXml, escapeXml, malStatusFor } from "@/lib/export/malXml";

function entry(overrides: Partial<NormalizedEntry> = {}): NormalizedEntry {
  return {
    malId: 1,
    mediaKind: "ANIME",
    title: "Cowboy Bebop",
    status: "COMPLETED",
    score: 9,
    progress: 26,
    progressVolumes: null,
    repeatCount: 0,
    priority: 1,
    startDate: "1998-04-03",
    finishDate: "1998-06-24",
    notes: null,
    customLists: [],
    ...overrides,
  };
}

/** Pulls the text of the first <name>...</name> inside a block, unescaping the five XML entities. */
function valueOf(xml: string, name: string): string | undefined {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml);
  if (!m) return undefined;
  return m[1]
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function blocks(xml: string, tag: "anime" | "manga"): string[] {
  return [...xml.matchAll(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`, "g"))].map((m) => m[0]);
}

test("escapeXml escapes the five XML-significant characters", () => {
  assert.equal(escapeXml(`<a href="x">&'</a>`), "&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;");
});

test("escapeXml keeps ampersands from double-escaping on the way back", () => {
  assert.equal(escapeXml("&lt;"), "&amp;lt;");
});

test("escapeXml strips characters XML 1.0 cannot carry", () => {
  assert.equal(escapeXml("a\u0000b\u0008c\u000Bd\u001Fe"), "abcde");
  assert.equal(escapeXml("x￾y￿z"), "xyz");
});

test("escapeXml keeps valid tab, newline, CR and astral characters", () => {
  assert.equal(escapeXml("a\tb\nc\rd"), "a\tb\nc\rd");
  assert.equal(escapeXml("🙂"), "🙂");
});

test("escapeXml drops unpaired surrogates but keeps valid pairs", () => {
  assert.equal(escapeXml("\uD800x"), "x");
  assert.equal(escapeXml("x\uDC00"), "x");
  assert.equal(escapeXml("🙂"), "🙂");
});

test("anime document has the MAL header and one anime block with the expected fields", () => {
  const xml = buildMalXml({
    kind: "anime",
    username: "fan",
    entries: [entry({ notes: "great & <short>", customLists: ["classics", "space"], priority: 2 })],
  });
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8" ?>\n<myanimelist>\n'));
  assert.ok(xml.trimEnd().endsWith("</myanimelist>"));
  assert.equal(valueOf(xml, "user_name"), "fan");
  assert.equal(valueOf(xml, "user_export_type"), "1");
  assert.equal(valueOf(xml, "user_total_anime"), "1");
  assert.equal(valueOf(xml, "user_total_completed"), "1");

  const [block] = blocks(xml, "anime");
  assert.equal(valueOf(block, "series_animedb_id"), "1");
  assert.equal(valueOf(block, "series_title"), "Cowboy Bebop");
  assert.equal(valueOf(block, "my_watched_episodes"), "26");
  assert.equal(valueOf(block, "my_score"), "9");
  assert.equal(valueOf(block, "my_status"), "Completed");
  assert.equal(valueOf(block, "my_start_date"), "1998-04-03");
  assert.equal(valueOf(block, "my_finish_date"), "1998-06-24");
  assert.equal(valueOf(block, "my_comments"), "great & <short>");
  assert.equal(valueOf(block, "my_tags"), "classics,space");
  assert.equal(valueOf(block, "my_priority"), "HIGH");
  assert.equal(valueOf(block, "update_on_import"), "1");
  assert.equal(valueOf(block, "my_rewatching"), "0");
  assert.equal(valueOf(block, "series_mangadb_id"), undefined);
});

test("manga document uses manga tags and skips anime entries", () => {
  const xml = buildMalXml({
    kind: "manga",
    username: null,
    entries: [
      entry({ malId: 2, mediaKind: "ANIME", title: "Anime only" }),
      entry({
        malId: 42,
        mediaKind: "MANGA",
        title: "Berserk",
        status: "CURRENT",
        progress: 100,
        progressVolumes: 12,
        repeatCount: 3,
        score: 0,
        startDate: null,
        finishDate: null,
      }),
    ],
  });
  assert.equal(valueOf(xml, "user_export_type"), "2");
  assert.equal(valueOf(xml, "user_total_manga"), "1");
  assert.equal(valueOf(xml, "user_total_reading"), "1");
  assert.equal(xml.includes("Anime only"), false);
  assert.equal(blocks(xml, "anime").length, 0);

  const [block] = blocks(xml, "manga");
  assert.equal(valueOf(block, "series_mangadb_id"), "42");
  assert.equal(valueOf(block, "series_title"), "Berserk");
  assert.equal(valueOf(block, "my_read_chapters"), "100");
  assert.equal(valueOf(block, "my_read_volumes"), "12");
  assert.equal(valueOf(block, "my_status"), "Reading");
  assert.equal(valueOf(block, "my_times_read"), "3");
  assert.equal(valueOf(block, "my_score"), "0");
  assert.equal(valueOf(block, "my_start_date"), "0000-00-00");
  assert.equal(valueOf(block, "my_finish_date"), "0000-00-00");
  assert.equal(valueOf(xml, "user_name"), "");
});

test("status mapping matches MAL's wording for both kinds", () => {
  assert.equal(malStatusFor("anime", "CURRENT").status, "Watching");
  assert.equal(malStatusFor("anime", "PLANNING").status, "Plan to Watch");
  assert.equal(malStatusFor("anime", "PAUSED").status, "On-Hold");
  assert.equal(malStatusFor("manga", "PLANNING").status, "Plan to Read");
  assert.equal(malStatusFor("manga", "CURRENT").status, "Reading");
  assert.equal(malStatusFor("manga", "DROPPED").status, "Dropped");
});

test("REPEATING is written as the base status with the rewatch flag set", () => {
  const xml = buildMalXml({
    kind: "anime",
    username: "fan",
    entries: [entry({ status: "REPEATING", progress: 5, repeatCount: 2 })],
  });
  const [block] = blocks(xml, "anime");
  assert.equal(valueOf(block, "my_status"), "Watching");
  assert.equal(valueOf(block, "my_rewatching"), "1");
  assert.equal(valueOf(block, "my_rewatching_ep"), "5");
  assert.equal(valueOf(block, "my_times_watched"), "2");
});

test("scores are rounded to whole MAL points and unrated scores stay 0", () => {
  const xml = buildMalXml({
    kind: "anime",
    username: null,
    entries: [
      entry({ malId: 1, score: 7.6 }),
      entry({ malId: 2, score: 0 }),
      entry({ malId: 3, score: 0.2 }),
      entry({ malId: 4, score: 8, scoreKnown: false }),
    ],
  });
  const [a, b, c, d] = blocks(xml, "anime");
  assert.equal(valueOf(a, "my_score"), "8");
  assert.equal(valueOf(b, "my_score"), "0");
  assert.equal(valueOf(c, "my_score"), "1");
  assert.equal(valueOf(d, "my_score"), "0");
});

test("malformed or partial dates become MAL's 0000-00-00", () => {
  const xml = buildMalXml({
    kind: "anime",
    username: null,
    entries: [entry({ startDate: "1998-4-3", finishDate: "" })],
  });
  const [block] = blocks(xml, "anime");
  assert.equal(valueOf(block, "my_start_date"), "0000-00-00");
  assert.equal(valueOf(block, "my_finish_date"), "0000-00-00");
});

test("title and notes with markup cannot break out of their element", () => {
  const evil = `</series_title><my_status>Completed</my_status><series_title>x`;
  const xml = buildMalXml({
    kind: "anime",
    username: "<b>",
    entries: [entry({ title: evil, notes: "]]> & </anime>" })],
  });
  const [block] = blocks(xml, "anime");
  assert.equal(valueOf(block, "series_title"), evil);
  assert.equal(valueOf(block, "my_status"), "Completed");
  assert.equal(valueOf(block, "my_comments"), "]]> & </anime>");
  assert.equal(valueOf(xml, "user_name"), "<b>");
  assert.equal(blocks(xml, "anime").length, 1);
  assert.equal(xml.includes("<b>"), false);
});

test("an empty list still yields a complete document with zero totals", () => {
  const xml = buildMalXml({ kind: "anime", username: "fan", entries: [] });
  assert.ok(xml.includes("<myinfo>"));
  assert.equal(valueOf(xml, "user_total_anime"), "0");
  assert.equal(blocks(xml, "anime").length, 0);
  assert.ok(xml.trimEnd().endsWith("</myanimelist>"));
});

test("custom lists are joined with commas and escaped", () => {
  const xml = buildMalXml({
    kind: "anime",
    username: null,
    entries: [entry({ customLists: ["a&b", "c"] })],
  });
  assert.equal(valueOf(blocks(xml, "anime")[0], "my_tags"), "a&b,c");
  assert.ok(xml.includes("a&amp;b,c"));
});
