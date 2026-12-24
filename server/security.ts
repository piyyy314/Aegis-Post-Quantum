import { timingSafeEqual } from "crypto";

export function tokenMatches(candidate: string, expectedToken: string): boolean {
  if (!expectedToken) return false;
  const supplied = Buffer.from(candidate || "");
  const expected = Buffer.from(expectedToken);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function isLoopbackAddress(address: string): boolean {
  const normalized = (address || "").toLowerCase().replace(/^::ffff:/, "");
  if (normalized === "::1" || normalized === "localhost") return true;
  const match = normalized.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  return Boolean(match && Number(match[1]) === 127 &&
    match.slice(1).every((octet) => Number(octet) >= 0 && Number(octet) <= 255));
}

export function parseAllowedOrigins(value: string): Set<string> {
  const origins = new Set<string>();
  for (const entry of (value || "").split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        origins.add(parsed.origin);
      }
    } catch {
      // Invalid origins are ignored rather than widened.
    }
  }
  return origins;
}

export function isApiRequestAuthorized(
  candidate: string,
  expectedToken: string,
  allowUnauthenticatedLoopback: boolean
): boolean {
  if (allowUnauthenticatedLoopback) return true;
  return tokenMatches(candidate, expectedToken);
}
