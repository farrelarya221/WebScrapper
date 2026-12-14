import { ChevronDown, ChevronUp, Search, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import type {
  LeadFilterMode,
  ScanConfig,
  ScanMergeMode,
} from "../../utils/types";

interface FilterPanelProps {
  config: ScanConfig;
  scanMergeMode: ScanMergeMode;
  isScanActive: boolean;
  filterMode: LeadFilterMode;
  searchQuery: string;
  counts: {
    all: number;
    noWebsite: number;
    socialOnly: number;
  };
  onConfigChange: (next: ScanConfig) => void;
  onConfigBlur: () => void;
  onScanMergeModeChange: (mode: ScanMergeMode) => void;
  onFilterModeChange: (mode: LeadFilterMode) => void;
  onSearchQueryChange: (query: string) => void;
}

export function FilterPanel({
  config,
  scanMergeMode,
  isScanActive,
  filterMode,
  searchQuery,
  counts,
  onConfigChange,
  onConfigBlur,
  onScanMergeModeChange,
  onFilterModeChange,
  onSearchQueryChange,
}: FilterPanelProps) {
  const [isConfigOpen, setIsConfigOpen] = useState(false);

  const handleNumberChange = (field: keyof ScanConfig, rawValue: string) => {
    const parsed = Number.parseInt(rawValue, 10);
    const safeVal = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
    onConfigChange({
      ...config,
      [field]: safeVal,
    });
  };

  return (
    <div className="space-y-2">
      {/* Panel Konfigurasi Scan (Collapsible) */}
      <div className="rounded-md border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setIsConfigOpen((prev) => !prev)}
          className="flex w-full items-center justify-between px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <span className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            <span>Konfigurasi Scan</span>
            <span className="text-[11px] font-normal text-slate-400">
              (Max {config.maxResults} · {config.minDelayMs}–{config.maxDelayMs}ms)
            </span>
          </span>
          {isConfigOpen ? (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>

        {isConfigOpen && (
          <div className="space-y-2.5 border-t border-slate-100 px-2.5 py-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600">
                  Max Results
                </span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  disabled={isScanActive}
                  value={config.maxResults || ""}
                  onChange={(e) => handleNumberChange("maxResults", e.target.value)}
                  onBlur={onConfigBlur}
                  className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none disabled:opacity-60"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600">
                  Min Reviews
                </span>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  disabled={isScanActive}
                  value={config.minReviews}
                  onChange={(e) => handleNumberChange("minReviews", e.target.value)}
                  onBlur={onConfigBlur}
                  className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none disabled:opacity-60"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600">
                  Min Delay (ms)
                </span>
                <input
                  type="number"
                  min={300}
                  max={30000}
                  step={100}
                  disabled={isScanActive}
                  value={config.minDelayMs || ""}
                  onChange={(e) => handleNumberChange("minDelayMs", e.target.value)}
                  onBlur={onConfigBlur}
                  className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none disabled:opacity-60"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-slate-600">
                  Max Delay (ms)
                </span>
                <input
                  type="number"
                  min={300}
                  max={60000}
                  step={100}
                  disabled={isScanActive}
                  value={config.maxDelayMs || ""}
                  onChange={(e) => handleNumberChange("maxDelayMs", e.target.value)}
                  onBlur={onConfigBlur}
                  className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none disabled:opacity-60"
                />
              </label>
            </div>

            <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-xs text-slate-700">
              <input
                type="checkbox"
                disabled={isScanActive}
                checked={config.includeSocialOnly}
                onChange={(e) =>
                  onConfigChange({
                    ...config,
                    includeSocialOnly: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
              />
              <span>Sertakan Sosmed/Marketplace Saja</span>
            </label>

            <div className="border-t border-slate-100 pt-2">
              <span className="block text-[11px] font-medium text-slate-600">
                Saat Memulai Scan Baru
              </span>
              <div className="mt-1 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isScanActive}
                  onClick={() => onScanMergeModeChange("merge")}
                  className={`rounded border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    scanMergeMode === "merge"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Gabungkan Hasil
                </button>
                <button
                  type="button"
                  disabled={isScanActive}
                  onClick={() => onScanMergeModeChange("replace")}
                  className={`rounded border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    scanMergeMode === "replace"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Hapus Data Lama
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Filter Tampilan Cepat + Pencarian Lokal */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-3 gap-1 rounded-md border border-slate-200 bg-slate-100 p-0.5">
          {(
            [
              { id: "all", label: "Semua", count: counts.all },
              { id: "no_website", label: "Tanpa Web", count: counts.noWebsite },
              { id: "social_only", label: "Sosmed", count: counts.socialOnly },
            ] as const
          ).map((item) => {
            const active = filterMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onFilterModeChange(item.id)}
                className={`flex items-center justify-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span className="truncate">{item.label}</span>
                <span
                  className={`tabular-nums text-[10px] ${
                    active ? "text-slate-600" : "text-slate-400"
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Filter hasil scan (nama, kategori, alamat)..."
            className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="Hapus pencarian"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
