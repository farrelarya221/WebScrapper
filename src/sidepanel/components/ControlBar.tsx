import { Pause, Play, RotateCcw, Square } from "lucide-react";
import type { ScanState } from "../../utils/types";

interface ControlBarProps {
  scanState: ScanState;
  isOnMapsTab: boolean;
  hasLeads: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onClear: () => void;
}

export function ControlBar({
  scanState,
  isOnMapsTab,
  hasLeads,
  onStart,
  onPause,
  onResume,
  onStop,
  onClear,
}: ControlBarProps) {
  const isScanning = scanState === "scrolling" || scanState === "extracting";
  const isPaused = scanState === "paused";
  const isActive = isScanning || isPaused;

  return (
    <div className="flex items-center gap-1.5">
      {!isActive ? (
        <button
          type="button"
          onClick={onStart}
          disabled={!isOnMapsTab}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Start Scan</span>
        </button>
      ) : (
        <>
          {isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Resume</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100"
            >
              <Pause className="h-3.5 w-3.5" />
              <span>Pause</span>
            </button>
          )}

          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100"
            title="Hentikan pemindaian"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>Stop</span>
          </button>
        </>
      )}

      <button
        type="button"
        onClick={onClear}
        disabled={isActive || !hasLeads}
        className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-45"
        title="Hapus semua data prospek tersimpan"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        <span>Clear</span>
      </button>
    </div>
  );
}
