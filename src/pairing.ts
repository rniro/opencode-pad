export type ScanResult = {
  base: string;
  loadUrl: string;
};

const CODE_RE = /^[A-Za-z0-9_-]+$/;

type ParsedHttpUrl = {
  origin: string;
  path: string;
};

function parseHttpUrl(raw: string): ParsedHttpUrl | null {
  const match = /^(https?):\/\/([^/?#\s]+)([^?#\s]*)/i.exec(raw.trim());
  if (!match) return null;
  const scheme = match[1].toLowerCase();
  const authority = match[2];
  if (!authority || authority.includes("@")) return null;
  const origin = `${scheme}://${authority}`;
  const path = match[3] || "/";
  return { origin, path };
}

export function normalizeServerUrl(raw: string): string {
  let value = raw.trim();
  if (!value) return "";
  if (!value.includes("://")) value = `http://${value}`;
  return value;
}

export function displayHost(base: string): string {
  return base.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
}

/**
 * Accepts the JSON payload carried by `opencode pair` QR codes:
 *   {"code":"...","urls":["https://...","http://..."]}
 * a pairing link (`http://host:port/auth/connect/<code>`),
 * or a plain server URL.
 */
export function parsePairing(raw: string): ScanResult[] | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("{")) {
    try {
      const payload = JSON.parse(trimmed) as { code?: unknown; urls?: unknown };
      if (typeof payload.code !== "string" || !CODE_RE.test(payload.code)) return null;
      if (!Array.isArray(payload.urls)) return null;
      const results: ScanResult[] = [];
      const seen = new Set<string>();
      for (const candidate of payload.urls) {
        if (typeof candidate !== "string") continue;
        const parsed = parseHttpUrl(candidate);
        if (!parsed || seen.has(parsed.origin)) continue;
        seen.add(parsed.origin);
        results.push({ base: parsed.origin, loadUrl: `${parsed.origin}/auth/connect/${payload.code}` });
      }
      return results.length ? results : null;
    } catch {
      return null;
    }
  }

  const normalized = normalizeServerUrl(trimmed);
  const parsed = parseHttpUrl(normalized);
  if (!parsed) return null;
  if (parsed.path.startsWith("/auth/connect/")) {
    return [{ base: parsed.origin, loadUrl: `${parsed.origin}${parsed.path}` }];
  }
  return [{ base: parsed.origin, loadUrl: parsed.origin }];
}

/** Picks the first candidate address that answers `/api/info` (200 or 401 both mean reachable). */
export async function firstReachable(results: ScanResult[]): Promise<ScanResult | null> {
  for (const result of results) {
    if (await reachable(result.base)) return result;
  }
  return null;
}

async function reachable(base: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${base}/api/info`, { signal: controller.signal });
    return typeof response.status === "number" && response.status > 0;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
