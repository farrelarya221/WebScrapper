import type { BusinessLead } from "./types";

/**
 * Menormalisasi URL Google Maps untuk deduplikasi dengan membuang query parameter
 * dan hash sementara mempertahankan path tempat serta ID tempat (!1s0x...:0x...).
 */
export function normalizeMapsUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  try {
    const parsed = new URL(trimmed);
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return trimmed.split("?")[0].split("#")[0].replace(/\/+$/, "");
  }
}

/**
 * Mengekstrak pengenal heksadesimal tempat Google Maps (!1s0x...:0x...) jika tersedia.
 */
export function extractPlaceHexId(mapsUrl: string): string | null {
  const match = mapsUrl.match(/!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i);
  return match ? match[1].toLowerCase() : null;
}

function normalizeTextKey(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Membuat kunci deduplikasi pasangan nama + alamat.
 */
export function makeNameAddressKey(name: string, address: string): string {
  const normName = normalizeTextKey(name);
  const normAddress = normalizeTextKey(address);
  if (!normName) return "";
  return `${normName}||${normAddress}`;
}

/**
 * Menghasilkan ID stabil untuk sebuah BusinessLead.
 */
export function createLeadId(mapsUrl: string, name: string, address: string): string {
  const hexId = extractPlaceHexId(mapsUrl);
  if (hexId) return `place:${hexId}`;

  const normalizedUrl = normalizeMapsUrl(mapsUrl);
  if (normalizedUrl) return normalizedUrl;

  return `biz:${makeNameAddressKey(name, address)}`;
}

/**
 * Memeriksa apakah kandidat prospek sudah ada di daftar (berdasarkan id, normalized mapsUrl,
 * atau pasangan name + address untuk menangkal duplikasi iklan/sponsored).
 */
export function isDuplicateLead(
  existingLeads: readonly BusinessLead[],
  candidate: BusinessLead,
): boolean {
  const candidateUrl = normalizeMapsUrl(candidate.mapsUrl);
  const candidateHex = extractPlaceHexId(candidate.mapsUrl);
  const candidateName = normalizeTextKey(candidate.name);
  const candidateAddress = normalizeTextKey(candidate.address);
  const candidatePair =
    candidateName && candidateAddress
      ? `${candidateName}||${candidateAddress}`
      : "";

  return existingLeads.some((item) => {
    if (item.id && candidate.id && item.id === candidate.id) return true;

    if (candidateHex) {
      const itemHex = extractPlaceHexId(item.mapsUrl);
      if (itemHex && itemHex === candidateHex) return true;
    }

    if (candidateUrl) {
      const itemUrl = normalizeMapsUrl(item.mapsUrl);
      if (itemUrl && itemUrl === candidateUrl) return true;
    }

    if (candidatePair) {
      const itemName = normalizeTextKey(item.name);
      const itemAddress = normalizeTextKey(item.address);
      if (itemName && itemAddress && `${itemName}||${itemAddress}` === candidatePair) {
        return true;
      }
    }

    // Jika keduanya tanpa alamat, cek kesamaan nama + nomor telepon non-kosong
    if (
      !candidateAddress &&
      !normalizeTextKey(item.address) &&
      candidateName &&
      normalizeTextKey(item.name) === candidateName &&
      candidate.phone &&
      item.phone &&
      candidate.phone.replace(/\D/g, "") === item.phone.replace(/\D/g, "")
    ) {
      return true;
    }

    return false;
  });
}

/**
 * Menggabungkan satu prospek baru ke daftar tanpa duplikasi.
 */
export function appendLeadUnique(
  existingLeads: readonly BusinessLead[],
  candidate: BusinessLead,
): BusinessLead[] {
  if (isDuplicateLead(existingLeads, candidate)) {
    return [...existingLeads];
  }
  return [candidate, ...existingLeads];
}

/**
 * Memeriksa apakah sebuah URL adalah halaman Google Maps yang didukung manifest.
 */
export function isGoogleMapsUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (host === "maps.google.com") return true;
    if (host === "www.google.com" && parsed.pathname.startsWith("/maps")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
