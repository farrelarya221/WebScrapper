import type { ScanProgress } from "../../utils/types";

interface StatsStripProps {
  totalScanned: number;
  noWebsiteCount: number;
  socialOnlyCount: number;
  progress: ScanProgress;
}

export function StatsStrip({
  totalScanned,
  noWebsiteCount,
  socialOnlyCount,
  progress,
}: StatsStripProps) {
  const isScrolling = progress.state === "scrolling";
  const isExtracting = progress.state === "extracting";
  const isPaused = progress.state === "paused";
  const showProgressBar = isScrolling || isExtracting || isPaused;

  const percent =
    progress.totalTargets > 0
      ? Math.min(100, Math.round((progress.processedCount / progress.totalTargets) * 100))
      : 0;

  let progressLabel = "";
  if (isScrolling) {
    progressLabel = `Menggulir daftar Google Maps... (${progress.collectedUrls} ditemukan)`;
  } else if (isExtracting) {
    progressLabel = `Mengekstrak detail ${progress.processedCount}/${progress.totalTargets} (${percent}%)`;
  } else if (isPaused) {
    progressLabel =
      progress.totalTargets > 0
        ? `Dijeda pada ${progress.processedCount}/${progress.totalTargets}`
        : `Dijeda (${progress.collectedUrls} listing terkumpul)`;
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
          <div className="text-[11px] font-medium text-slate-500">Dipindai</div>
          <div className="mt-0.5 text-base font-semibold tabular-nums text-slate-900">
            {totalScanned}
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            <span>Tanpa Web</span>
          </div>
          <div className="mt-0.5 text-base font-semibold tabular-nums text-slate-900">
            {noWebsiteCount}
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
          <div className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
            <span>Sosmed Saja</span>
          </div>
          <div className="mt-0.5 text-base font-semibold tabular-nums text-slate-900">
            {socialOnlyCount}
          </div>
        </div>
      </div>

      {showProgressBar && (
        <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
          <div className="flex items-center justify-between text-[11px] text-slate-600">
            <span className="truncate font-medium">{progressLabel}</span>
            {progress.totalTargets > 0 && (
              <span className="ml-2 shrink-0 tabular-nums font-semibold text-slate-800">
                {percent}%
              </span>
            )}
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            {isScrolling ? (
              <div className="h-full w-2/5 animate-pulse rounded-full bg-slate-700" />
            ) : (
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isPaused ? "bg-amber-500" : "bg-slate-900"
                }`}
                style={{ width: `${Math.max(4, percent)}%` }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
