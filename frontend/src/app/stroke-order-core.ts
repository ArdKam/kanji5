import { getStrokeOrderPackStatus } from "./stroke-order-resource-manager";

export const STROKE_ORDER_VERSION = "1.0.0";
export const KANJIVG_BASE_URL = "https://raw.githubusercontent.com/KanjiVG/kanjivg/422b5538595676da918c288a4230cb5e22a1ee7e/kanji";

export function normalizeStrokeOrderCharacter(value: unknown): string {
  return Array.from(String(value || "").trim()).slice(0, 1).join("");
}

export function kanjiSvgUrl(character: string): string {
  const normalized = normalizeStrokeOrderCharacter(character);
  if (!normalized) return "";
  const codePoint = normalized.codePointAt(0);
  if (codePoint === undefined) return "";
  const filename = codePoint.toString(16).padStart(5, "0").toLowerCase() + ".svg";
  return KANJIVG_BASE_URL + "/" + filename;
}

export type StrokePath = { strokeNumber: number; d: string };

export function parseStrokePaths(svgText: string): StrokePath[] {
  const source = String(svgText || "");
  const rows: StrokePath[] = [];
  const pattern = /<path\s+id="[^"]+-s(\d+)"[^>]*\bd="([^"]+)"/g;
  for (const match of source.matchAll(pattern)) {
    const strokeNumber = Number(match[1]);
    const d = String(match[2] || "").trim();
    if (!Number.isInteger(strokeNumber) || strokeNumber < 1 || !d) continue;
    rows.push({ strokeNumber, d });
  }
  rows.sort((a, b) => a.strokeNumber - b.strokeNumber || a.d.localeCompare(b.d));
  const unique: StrokePath[] = [];
  const seen = new Set<number>();
  for (const row of rows) {
    if (seen.has(row.strokeNumber)) continue;
    seen.add(row.strokeNumber);
    unique.push(row);
  }
  return unique;
}


type KanjiVgPackPayload = {
  schemaVersion: number;
  datasetId: string;
  count: number;
  source?: { commit?: string; license?: string };
  catalog?: { datasetId?: string; count?: number };
  assets?: Record<string, string>;
};

let offlineStrokeOrderAssets: Promise<Record<string, string> | null> | null = null;

export function invalidateStrokeOrderPackCache(): void {
  offlineStrokeOrderAssets = null;
}

async function getInstalledStrokeOrderAssets(): Promise<Record<string, string> | null> {
  if (!offlineStrokeOrderAssets) {
    offlineStrokeOrderAssets = (async () => {
      const status = await getStrokeOrderPackStatus().catch(() => null);
      if (!status?.installed) return null;

      const response = await fetch("./kanjivg-stroke-order-pack.json", { cache: "force-cache" });
      if (!response.ok) return null;
      const payload = await response.json() as KanjiVgPackPayload;
      if (
        payload?.schemaVersion !== 1 ||
        payload.datasetId !== "kanji5-kanjivg-stroke-order" ||
        payload.count !== 2136 ||
        payload.catalog?.datasetId !== "kanji-joyo" ||
        payload.catalog?.count !== 2136 ||
        payload.source?.commit !== "422b5538595676da918c288a4230cb5e22a1ee7e" ||
        payload.source?.license !== "CC BY-SA 3.0" ||
        !payload.assets ||
        typeof payload.assets !== "object"
      ) {
        throw new Error("STROKE_ORDER_LOCAL_PACK_SCHEMA_INVALID");
      }
      return payload.assets;
    })().catch(() => null);
  }
  return offlineStrokeOrderAssets;
}

export async function loadStrokeOrderSvg(character: string): Promise<string> {
  const normalized = normalizeStrokeOrderCharacter(character);
  if (!normalized) throw new Error("STROKE_ORDER_INVALID_KANJI");

  const assets = await getInstalledStrokeOrderAssets();
  const localSvg = assets?.[normalized];
  if (typeof localSvg === "string" && localSvg.length > 0) return localSvg;

  const url = kanjiSvgUrl(normalized);
  if (!url) throw new Error("STROKE_ORDER_INVALID_KANJI");
  const response = await fetch(url, { cache: "force-cache" });
  if (!response.ok) throw new Error("KANJIVG_REQUEST_FAILED");
  return response.text();
}
