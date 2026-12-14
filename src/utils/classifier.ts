import type { WebsiteStatus } from "./types";

/**
 * Daftar domain media sosial, marketplace, link-in-bio, dan pemendek tautan
 * yang diklasifikasikan sebagai "social_only" (bukan website bisnis mandiri).
 */
export const SOCIAL_ONLY_DOMAINS: readonly string[] = [
  "instagram.com",
  "facebook.com",
  "fb.com",
  "tiktok.com",
  "linktr.ee",
  "wa.me",
  "whatsapp.com",
  "shopee.co.id",
  "tokopedia.com",
  "bukalapak.com",
  "lazada.co.id",
  "gofood.co.id",
  "grab.com",
  "bit.ly",
  "s.id",
  "beacons.ai",
  "carrd.co",
  "youtube.com",
  "youtu.be",
  "twitter.com",
  "x.com",
  "threads.net",
];

/**
 * Membersihkan URL mentah dari Google Maps, termasuk membuka tautan redirect
 * seperti https://www.google.com/url?q=https://instagram.com/...
 */
export function cleanWebsiteUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl) return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProtocol);

    // Buka redirect bawaan Google Maps jika ada
    const hostLower = parsed.hostname.toLowerCase();
    if (
      (hostLower === "google.com" ||
        hostLower === "www.google.com" ||
        hostLower.endsWith(".google.com")) &&
      parsed.pathname === "/url"
    ) {
      const target = parsed.searchParams.get("q") || parsed.searchParams.get("url");
      if (target && target.trim()) {
        return cleanWebsiteUrl(target);
      }
    }

    return parsed.href;
  } catch {
    return trimmed;
  }
}

/**
 * Mengekstrak hostname yang sudah dinormalisasi (lowercase, tanpa prefix www./m./api.).
 */
export function extractNormalizedHostname(rawUrl: string): string {
  const cleaned = cleanWebsiteUrl(rawUrl);
  if (!cleaned) return "";

  try {
    const withProtocol = /^https?:\/\//i.test(cleaned)
      ? cleaned
      : `https://${cleaned}`;
    const parsed = new URL(withProtocol);
    let hostname = parsed.hostname.toLowerCase().trim();

    // Hapus awalan www., m., api. secara berulang bila bertumpuk
    let changed = true;
    while (changed) {
      changed = false;
      for (const prefix of ["www.", "m.", "api."]) {
        if (hostname.startsWith(prefix)) {
          hostname = hostname.slice(prefix.length);
          changed = true;
        }
      }
    }

    return hostname;
  } catch {
    return "";
  }
}

/**
 * Mengklasifikasikan status website bisnis:
 * - "no_website": string kosong
 * - "social_only": cocok dengan domain media sosial/marketplace/shortlink atau subdomainnya
 * - "has_website": domain website mandiri lainnya
 */
export function classifyWebsite(rawUrl: string | null | undefined): WebsiteStatus {
  if (!rawUrl || !rawUrl.trim()) {
    return "no_website";
  }

  const hostname = extractNormalizedHostname(rawUrl);
  if (!hostname) {
    return "no_website";
  }

  const isSocialOnly = SOCIAL_ONLY_DOMAINS.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );

  return isSocialOnly ? "social_only" : "has_website";
}
