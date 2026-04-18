const CACHE_KEY = "cropguard:geocode:v1";
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

type CacheEntry = { label: string; at: number };

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function readCache(): Record<string, CacheEntry> {
  if (typeof localStorage === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
  } catch {
    return {};
  }
}

function writeCache(cache: Record<string, CacheEntry>) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* quota */
  }
}

export async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  const key = `${round(lat)},${round(lon)}`;
  const cache = readCache();
  const hit = cache[key];
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.label;

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=10`,
      { headers: { Accept: "application/json" } },
    );
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};
    const parts = [
      addr.state_district || addr.county || addr.city || addr.town || addr.village,
      addr.state,
      addr.country,
    ].filter(Boolean);
    const label = parts.length > 0 ? parts.join(", ") : (data?.display_name ?? null);
    if (label) {
      cache[key] = { label, at: Date.now() };
      writeCache(cache);
    }
    return label;
  } catch {
    return null;
  }
}
