export type WebsiteStatus = "no_website" | "social_only" | "has_website";

export interface BusinessLead {
  id: string;                 // Hash atau normalized mapsUrl untuk deduplikasi
  name: string;
  category: string;
  rating: number | null;
  reviewCount: number;
  phone: string;
  waLink: string;             // Kosong jika nomor telepon rumah / tidak valid
  address: string;
  website: string;
  websiteStatus: WebsiteStatus;
  mapsUrl: string;
  scrapedAt: string;          // ISO timestamp
}

export interface ScanConfig {
  maxResults: number;         // Default: 50
  minDelayMs: number;         // Default: 1500
  maxDelayMs: number;         // Default: 3000
  includeSocialOnly: boolean; // Default: true
  minReviews: number;         // Default: 0
}

export type ScanState =
  | "idle"
  | "scrolling"
  | "extracting"
  | "paused"
  | "completed"
  | "error";

export interface ScanProgress {
  state: ScanState;
  collectedUrls: number;
  processedCount: number;
  totalTargets: number;
  matchedLeads: number;
  errorMessage?: string;
}

export type LeadFilterMode = "all" | "no_website" | "social_only";

export type ScanMergeMode = "merge" | "replace";

export type ExtensionMessage =
  | { type: "START_SCAN"; config: ScanConfig }
  | { type: "PAUSE_SCAN" }
  | { type: "RESUME_SCAN" }
  | { type: "STOP_SCAN" }
  | { type: "GET_STATUS" }
  | { type: "PROGRESS_UPDATE"; progress: ScanProgress }
  | { type: "LEAD_FOUND"; lead: BusinessLead }
  | { type: "SCAN_FINISHED"; progress: ScanProgress }
  | { type: "SCAN_ERROR"; errorMessage: string; progress: ScanProgress };

export interface StatusResponse {
  ok: boolean;
  progress: ScanProgress;
}

export const DEFAULT_SCAN_CONFIG: ScanConfig = {
  maxResults: 50,
  minDelayMs: 1500,
  maxDelayMs: 3000,
  includeSocialOnly: true,
  minReviews: 0,
};

export const DEFAULT_OUTREACH_TEMPLATE =
  "Halo {name}, saya lihat profil usahanya di Google Maps. Apakah saat ini sedang berencana membuat website profesional untuk {category}?";

export const INITIAL_SCAN_PROGRESS: ScanProgress = {
  state: "idle",
  collectedUrls: 0,
  processedCount: 0,
  totalTargets: 0,
  matchedLeads: 0,
};

/**
 * Memastikan konfigurasi scan berada dalam batas aman dan valid.
 */
export function sanitizeScanConfig(raw: Partial<ScanConfig> | undefined): ScanConfig {
  const maxResults = clampInt(raw?.maxResults ?? DEFAULT_SCAN_CONFIG.maxResults, 1, 500);
  const minDelayMs = clampInt(raw?.minDelayMs ?? DEFAULT_SCAN_CONFIG.minDelayMs, 300, 30000);
  const rawMaxDelay = clampInt(raw?.maxDelayMs ?? DEFAULT_SCAN_CONFIG.maxDelayMs, 300, 60000);
  const maxDelayMs = Math.max(minDelayMs, rawMaxDelay);
  const minReviews = clampInt(raw?.minReviews ?? DEFAULT_SCAN_CONFIG.minReviews, 0, 1000000);
  const includeSocialOnly =
    typeof raw?.includeSocialOnly === "boolean"
      ? raw.includeSocialOnly
      : DEFAULT_SCAN_CONFIG.includeSocialOnly;

  return {
    maxResults,
    minDelayMs,
    maxDelayMs,
    includeSocialOnly,
    minReviews,
  };
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}
