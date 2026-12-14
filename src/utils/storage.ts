import {
  DEFAULT_OUTREACH_TEMPLATE,
  DEFAULT_SCAN_CONFIG,
  sanitizeScanConfig,
  type BusinessLead,
  type ScanConfig,
  type ScanMergeMode,
} from "./types";

export interface StoredAppState {
  leads: BusinessLead[];
  config: ScanConfig;
  outreachTemplate: string;
  scanMergeMode: ScanMergeMode;
  totalScanned: number;
}

const STORAGE_KEYS = [
  "leads",
  "config",
  "outreachTemplate",
  "scanMergeMode",
  "totalScanned",
] as const;

function hasChromeStorage(): boolean {
  return (
    typeof chrome !== "undefined" &&
    typeof chrome.storage !== "undefined" &&
    typeof chrome.storage.local !== "undefined"
  );
}

/**
 * Memuat seluruh state persisten dari chrome.storage.local dengan nilai fallback aman.
 */
export async function loadAppState(): Promise<StoredAppState> {
  if (!hasChromeStorage()) {
    return {
      leads: [],
      config: { ...DEFAULT_SCAN_CONFIG },
      outreachTemplate: DEFAULT_OUTREACH_TEMPLATE,
      scanMergeMode: "merge",
      totalScanned: 0,
    };
  }

  try {
    const data = await chrome.storage.local.get([...STORAGE_KEYS]);

    const leads: BusinessLead[] = Array.isArray(data.leads)
      ? (data.leads as BusinessLead[])
      : [];
    const config = sanitizeScanConfig(data.config as Partial<ScanConfig> | undefined);
    const outreachTemplate =
      typeof data.outreachTemplate === "string" && data.outreachTemplate.trim().length > 0
        ? data.outreachTemplate
        : DEFAULT_OUTREACH_TEMPLATE;
    const scanMergeMode: ScanMergeMode =
      data.scanMergeMode === "replace" ? "replace" : "merge";
    const totalScanned =
      typeof data.totalScanned === "number" && Number.isFinite(data.totalScanned)
        ? Math.max(0, Math.round(data.totalScanned))
        : 0;

    return {
      leads,
      config,
      outreachTemplate,
      scanMergeMode,
      totalScanned,
    };
  } catch {
    return {
      leads: [],
      config: { ...DEFAULT_SCAN_CONFIG },
      outreachTemplate: DEFAULT_OUTREACH_TEMPLATE,
      scanMergeMode: "merge",
      totalScanned: 0,
    };
  }
}

/**
 * Menyimpan sebagian atau seluruh state ke chrome.storage.local secara aman.
 */
export async function saveAppState(patch: Partial<StoredAppState>): Promise<void> {
  if (!hasChromeStorage()) return;
  try {
    await chrome.storage.local.set(patch);
  } catch {
    // Abaikan error kuota sementara agar UI tetap responsif
  }
}
