import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MAX_REMOTE_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map(Number);
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  const inRange = (start: string, bits: number): boolean => {
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (n & mask) === (ipv4ToInt(start) & mask);
  };
  return (
    inRange("0.0.0.0", 8) || // "this" network
    inRange("10.0.0.0", 8) || // RFC1918
    inRange("100.64.0.0", 10) || // CGNAT
    inRange("127.0.0.0", 8) || // loopback
    inRange("169.254.0.0", 16) || // link-local / cloud metadata
    inRange("172.16.0.0", 12) || // RFC1918
    inRange("192.0.0.0", 24) || // IETF protocol
    inRange("192.0.2.0", 24) || // TEST-NET-1
    inRange("192.168.0.0", 16) || // RFC1918
    inRange("198.18.0.0", 15) || // benchmark
    inRange("198.51.100.0", 24) || // TEST-NET-2
    inRange("203.0.113.0", 24) || // TEST-NET-3
    inRange("224.0.0.0", 4) || // multicast
    inRange("240.0.0.0", 4) // reserved
  );
}

function isPrivateOrReservedAddress(address: string): boolean {
  const lower = address.toLowerCase();
  const ver = isIP(lower);
  if (ver === 4) {
    return isPrivateOrReservedIpv4(lower);
  }
  if (ver === 6) {
    if (lower === "::" || lower === "::1") return true;
    // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1
    const v4Mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (v4Mapped) return isPrivateOrReservedIpv4(v4Mapped[1]);
    // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
    if (
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("fe8") ||
      lower.startsWith("fe9") ||
      lower.startsWith("fea") ||
      lower.startsWith("feb") ||
      lower.startsWith("ff")
    ) {
      return true;
    }
    return false;
  }
  return true;
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function isHexColor(raw: string): boolean {
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(raw.trim());
}

export function sanitizeCssColor(raw: string | undefined, fallback: string): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (isHexColor(trimmed)) return trimmed;
  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i
  );
  if (rgbaMatch) {
    const r = Number(rgbaMatch[1]);
    const g = Number(rgbaMatch[2]);
    const b = Number(rgbaMatch[3]);
    if (r <= 255 && g <= 255 && b <= 255) return trimmed;
  }
  return fallback;
}

/**
 * Validates that a remote image URL is HTTPS-only, resolves exclusively to public
 * unicast IPs (blocks localhost, private networks, and cloud metadata SSRF),
 * and checks MIME type and byte cap. Redirects are disabled to avoid redirect SSRF.
 */
export async function fetchSafeRemoteImage(
  rawUrl: string,
  allowedHosts?: Set<string>
): Promise<{ buffer: Buffer; mimeType: string }> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Invalid image URL.");
  }

  if (url.protocol !== "https:") {
    throw new Error("Only HTTPS image URLs are allowed.");
  }
  if (url.username || url.password) {
    throw new Error("Image URLs must not contain credentials.");
  }
  if (allowedHosts && !allowedHosts.has(url.hostname.toLowerCase())) {
    throw new Error("Image host is not permitted.");
  }
  if (url.hostname === "localhost" || url.hostname.endsWith(".localhost")) {
    throw new Error("Private image hosts are not allowed.");
  }

  // URL retains IPv6 brackets, whereas Node's IP checks expect a bare address.
  const host = url.hostname.startsWith("[") ? url.hostname.slice(1, -1) : url.hostname;
  if (isIP(host)) {
    if (host.startsWith("::ffff:") || isPrivateOrReservedAddress(host)) {
      throw new Error("Private or reserved IP addresses are not allowed.");
    }
  } else {
    const addresses = await lookup(url.hostname, { all: true });
    if (addresses.length === 0 || addresses.some((a) => isPrivateOrReservedAddress(a.address))) {
      throw new Error("Image host resolved to a restricted address.");
    }
  }

  const resp = await fetch(url.toString(), {
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.timeout(12_000),
  });

  if (resp.status >= 300 && resp.status < 400) {
    throw new Error("Image URL redirects are not permitted.");
  }
  if (!resp.ok) {
    throw new Error(`Failed to fetch source image (HTTP ${resp.status}).`);
  }

  const rawContentType = (resp.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(rawContentType)) {
    throw new Error("Remote URL did not return a supported raster image type.");
  }

  const contentLength = Number(resp.headers.get("content-length") || 0);
  if (contentLength > MAX_REMOTE_IMAGE_BYTES) {
    throw new Error("Remote image exceeds the 8 MB limit.");
  }

  if (!resp.body) throw new Error("Remote image is empty.");
  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REMOTE_IMAGE_BYTES) {
        await reader.cancel();
        throw new Error("Remote image exceeds the 8 MB limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!total) throw new Error("Remote image is empty.");
  return { buffer: Buffer.concat(chunks, total), mimeType: rawContentType };
}

export function isLocalhostOrigin(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "::1";
  } catch {
    return false;
  }
}

export function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
