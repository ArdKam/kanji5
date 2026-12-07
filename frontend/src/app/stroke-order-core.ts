import { getStrokeOrderPackStatus } from "./resource-manager-client";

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


type OfflineStrokeOrderPack = { count: number; assets: Record<string, string> };

let packAvailability: Promise<boolean> | null = null;
let offlinePack: Promise<OfflineStrokeOrderPack | null> | null = null;

export function resetStrokeOrderPackAvailabilityCache(): void {
  packAvailability = null;
  offlinePack = null;
}

async function isOfflinePackInstalled(): Promise<boolean> {
  if (!packAvailability) {
    packAvailability = getStrokeOrderPackStatus()
      .then(status => status.installed)
      .catch(() => false);
  }
  return packAvailability;
}

async function readOfflineStrokeOrderPack(): Promise<OfflineStrokeOrderPack | null> {
  if (!offlinePack) {
    offlinePack = (async () => {
      const response = await fetch("./stroke-order-pack.json", { cache: "force-cache" });
      if (!response.ok) throw new Error("STROKE_ORDER_OPTIONAL_PACK_UNAVAILABLE");
      const data = await response.json() as Partial<OfflineStrokeOrderPack> & {
        schemaVersion?: number;
        datasetId?: string;
      };
      if (
        data.schemaVersion !== 1
        || data.datasetId !== "kanji5-kanjivg-stroke-order"
        || Number(data.count) !== 2136
        || !data.assets
        || typeof data.assets !== "object"
        || Array.isArray(data.assets)
        || Object.keys(data.assets).length !== 2136
      ) {
        throw new Error("STROKE_ORDER_OPTIONAL_PACK_INVALID");
      }
      return data as OfflineStrokeOrderPack;
    })().catch(error => {
      offlinePack = null;
      throw error;
    });
  }
  return offlinePack;
}

export async function loadStrokeOrderSvg(
  character: string,
  signal?: AbortSignal
): Promise<string> {
  const normalized = normalizeStrokeOrderCharacter(character);
  if (!normalized) throw new Error("STROKE_ORDER_CHARACTER_INVALID");

  if (await isOfflinePackInstalled()) {
    try {
      const pack = await readOfflineStrokeOrderPack();
      const svg = pack?.assets[normalized];
      if (typeof svg === "string" && svg.includes("<svg") && svg.includes("<path")) {
        return svg;
      }
    } catch {
      // The individually cached KanjiVG asset remains the compatibility fallback.
    }
  }

  const url = kanjiSvgUrl(normalized);
  if (!url) throw new Error("STROKE_ORDER_CHARACTER_INVALID");
  const response = await fetch(url, { cache: "force-cache", signal });
  if (!response.ok) throw new Error("KANJIVG_REQUEST_FAILED");
  return response.text();
}
