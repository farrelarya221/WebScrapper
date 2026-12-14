import {
  AlertCircle,
  Download,
  FileJson,
  MapPin,
  MessageSquareText,
  RefreshCw,
  Settings,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { appendLeadUnique, isGoogleMapsUrl } from "../utils/dedupe";
import { exportLeadsToCsv, exportLeadsToJson } from "../utils/exporter";
import { renderOutreachMessage } from "../utils/phone";
import { loadAppState, saveAppState } from "../utils/storage";
import {
  DEFAULT_OUTREACH_TEMPLATE,
  DEFAULT_SCAN_CONFIG,
  INITIAL_SCAN_PROGRESS,
  sanitizeScanConfig,
  type BusinessLead,
  type ExtensionMessage,
  type LeadFilterMode,
  type ScanConfig,
  type ScanMergeMode,
  type ScanProgress,
  type StatusResponse,
} from "../utils/types";
import { ControlBar } from "./components/ControlBar";
import { FilterPanel } from "./components/FilterPanel";
import { LeadList } from "./components/LeadList";
import { OutreachModal } from "./components/OutreachModal";
import { StatsStrip } from "./components/StatsStrip";

type ActiveTabView = "leads" | "settings";

const STATE_BADGE_MAP: Record<
  ScanProgress["state"],
  { label: string; dotClass: string }
> = {
  idle: { label: "Siap", dotClass: "bg-slate-400" },
  scrolling: { label: "Menggulir", dotClass: "bg-sky-500 animate-pulse" },
  extracting: { label: "Mengekstrak", dotClass: "bg-emerald-500 animate-pulse" },
  paused: { label: "Dijeda", dotClass: "bg-amber-500" },
  completed: { label: "Selesai", dotClass: "bg-emerald-600" },
  error: { label: "Error", dotClass: "bg-rose-500" },
};

export default function App() {
  const [activeView, setActiveView] = useState<ActiveTabView>("leads");
  const [leads, setLeads] = useState<BusinessLead[]>([]);
  const [config, setConfig] = useState<ScanConfig>(DEFAULT_SCAN_CONFIG);
  const [outreachTemplate, setOutreachTemplate] = useState<string>(
    DEFAULT_OUTREACH_TEMPLATE,
  );
  const [scanMergeMode, setScanMergeMode] = useState<ScanMergeMode>("merge");
  const [totalScanned, setTotalScanned] = useState<number>(0);

  const [progress, setProgress] = useState<ScanProgress>(INITIAL_SCAN_PROGRESS);
  const [filterMode, setFilterMode] = useState<LeadFilterMode>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isOutreachModalOpen, setIsOutreachModalOpen] = useState<boolean>(false);

  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const [isOnMapsTab, setIsOnMapsTab] = useState<boolean>(false);
  const [needsTabReload, setNeedsTabReload] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState<boolean>(false);

  const scanTabIdRef = useRef<number | null>(null);
  const scanBaseCountRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  /**
   * Mengirim pesan ke content script di tab tertentu secara aman.
   */
  const sendToTab = useCallback(
    async (
      tabId: number,
      message: ExtensionMessage,
    ): Promise<StatusResponse | null> => {
      try {
        const response = (await chrome.tabs.sendMessage(
          tabId,
          message,
        )) as StatusResponse | undefined;
        setNeedsTabReload(false);
        return response ?? null;
      } catch {
        return null;
      }
    },
    [],
  );

  /**
   * Memeriksa konteks tab aktif (apakah halaman Google Maps & apakah content script siap).
   */
  const refreshActiveTabContext = useCallback(async () => {
    if (typeof chrome === "undefined" || !chrome.tabs?.query) return;

    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const activeTab = tabs[0];
      const tabId = activeTab?.id ?? null;
      const onMaps = isGoogleMapsUrl(activeTab?.url);

      setActiveTabId(tabId);
      setIsOnMapsTab(onMaps);

      if (onMaps && tabId !== null) {
        const res = await sendToTab(tabId, { type: "GET_STATUS" });
        if (res?.progress) {
          setProgress(res.progress);
          if (
            res.progress.state === "scrolling" ||
            res.progress.state === "extracting" ||
            res.progress.state === "paused"
          ) {
            scanTabIdRef.current = tabId;
          }
        } else {
          // Tab Google Maps sudah terbuka sebelum ekstensi dipasang/dimuat ulang
          setNeedsTabReload(true);
          if (scanTabIdRef.current === tabId) {
            setProgress((prev) =>
              prev.state === "scrolling" ||
              prev.state === "extracting" ||
              prev.state === "paused"
                ? {
                    ...prev,
                    state: "error",
                    errorMessage:
                      "Koneksi ke tab Google Maps terputus. Muat ulang tab Google Maps lalu coba kembali.",
                  }
                : prev,
            );
            scanTabIdRef.current = null;
          }
        }
      } else {
        setNeedsTabReload(false);
      }
    } catch {
      setIsOnMapsTab(false);
    }
  }, [sendToTab]);

  // 1. Muat state tersimpan dari chrome.storage.local saat Side Panel dibuka
  useEffect(() => {
    let mounted = true;
    void loadAppState().then((stored) => {
      if (!mounted) return;
      setLeads(stored.leads);
      setConfig(stored.config);
      setOutreachTemplate(stored.outreachTemplate);
      setScanMergeMode(stored.scanMergeMode);
      setTotalScanned(stored.totalScanned);
      setIsHydrated(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // 2. Pantau tab aktif & navigasi/reload halaman saat scan berjalan
  useEffect(() => {
    void refreshActiveTabContext();

    if (typeof chrome === "undefined" || !chrome.tabs) return;

    const handleActivated = () => {
      void refreshActiveTabContext();
    };

    const handleUpdated = (
      tabId: number,
      changeInfo: chrome.tabs.TabChangeInfo,
    ) => {
      // Tangani reload/navigasi pada tab yang sedang dipindai
      if (
        scanTabIdRef.current === tabId &&
        changeInfo.status === "loading"
      ) {
        setProgress((prev) => {
          if (
            prev.state === "scrolling" ||
            prev.state === "extracting" ||
            prev.state === "paused"
          ) {
            scanTabIdRef.current = null;
            return {
              ...prev,
              state: "idle",
              errorMessage:
                "Tab Google Maps dimuat ulang saat pemindaian berjalan. Pemindaian dihentikan dengan aman.",
            };
          }
          return prev;
        });
      }

      if (changeInfo.status === "complete" || changeInfo.url) {
        void refreshActiveTabContext();
      }
    };

    const handleRemoved = (tabId: number) => {
      if (scanTabIdRef.current === tabId) {
        scanTabIdRef.current = null;
        setProgress((prev) => ({
          ...prev,
          state: "idle",
          errorMessage: "Tab Google Maps ditutup saat pemindaian berlangsung.",
        }));
      }
    };

    chrome.tabs.onActivated.addListener(handleActivated);
    chrome.tabs.onUpdated.addListener(handleUpdated);
    chrome.tabs.onRemoved.addListener(handleRemoved);

    return () => {
      chrome.tabs.onActivated.removeListener(handleActivated);
      chrome.tabs.onUpdated.removeListener(handleUpdated);
      chrome.tabs.onRemoved.removeListener(handleRemoved);
    };
  }, [refreshActiveTabContext]);

  // 3. Terima event real-time dari content script (LEAD_FOUND, PROGRESS_UPDATE, SCAN_FINISHED, SCAN_ERROR)
  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.runtime?.onMessage) return;

    const handleMessage = (message: ExtensionMessage) => {
      switch (message.type) {
        case "LEAD_FOUND": {
          setLeads((prev) => {
            const next = appendLeadUnique(prev, message.lead);
            if (next.length !== prev.length) {
              void saveAppState({ leads: next });
            }
            return next;
          });
          break;
        }

        case "PROGRESS_UPDATE": {
          setProgress(message.progress);
          const scannedNow =
            scanBaseCountRef.current + message.progress.processedCount;
          setTotalScanned((prev) => {
            const next = Math.max(prev, scannedNow);
            if (next !== prev) {
              void saveAppState({ totalScanned: next });
            }
            return next;
          });
          break;
        }

        case "SCAN_FINISHED": {
          scanTabIdRef.current = null;
          setProgress(message.progress);
          const scannedNow =
            scanBaseCountRef.current + message.progress.processedCount;
          setTotalScanned((prev) => {
            const next = Math.max(prev, scannedNow);
            void saveAppState({ totalScanned: next });
            return next;
          });
          showToast(
            `Scan selesai: ${message.progress.matchedLeads} prospek baru ditemukan.`,
          );
          break;
        }

        case "SCAN_ERROR": {
          scanTabIdRef.current = null;
          setProgress({
            ...message.progress,
            state: "error",
            errorMessage: message.errorMessage,
          });
          break;
        }

        default:
          break;
      }
    };

    chrome.runtime.onMessage.addListener(handleMessage);
    return () => {
      chrome.runtime.onMessage.removeListener(handleMessage);
    };
  }, [showToast]);

  // Simpan perubahan config, template, & scan mode ke chrome.storage.local
  const handleConfigChange = (next: ScanConfig) => {
    setConfig(next);
    if (isHydrated) {
      void saveAppState({ config: sanitizeScanConfig(next) });
    }
  };

  const handleConfigBlur = () => {
    const clean = sanitizeScanConfig(config);
    setConfig(clean);
    if (isHydrated) {
      void saveAppState({ config: clean });
    }
  };

  const handleScanMergeModeChange = (mode: ScanMergeMode) => {
    setScanMergeMode(mode);
    if (isHydrated) {
      void saveAppState({ scanMergeMode: mode });
    }
  };

  const handleTemplateSave = (nextTemplate: string) => {
    setOutreachTemplate(nextTemplate);
    void saveAppState({ outreachTemplate: nextTemplate });
    showToast("Template pesan WhatsApp disimpan.");
  };

  // Kontrol Scan
  const handleStartScan = async () => {
    if (activeTabId === null || !isOnMapsTab) return;

    const cleanConfig = sanitizeScanConfig(config);
    setConfig(cleanConfig);
    void saveAppState({ config: cleanConfig });

    if (scanMergeMode === "replace") {
      setLeads([]);
      setTotalScanned(0);
      scanBaseCountRef.current = 0;
      void saveAppState({ leads: [], totalScanned: 0 });
    } else {
      scanBaseCountRef.current = totalScanned;
    }

    scanTabIdRef.current = activeTabId;
    setProgress({
      ...INITIAL_SCAN_PROGRESS,
      state: "scrolling",
    });

    const response = await sendToTab(activeTabId, {
      type: "START_SCAN",
      config: cleanConfig,
    });

    if (!response) {
      scanTabIdRef.current = null;
      setNeedsTabReload(true);
      setProgress({
        ...INITIAL_SCAN_PROGRESS,
        state: "error",
        errorMessage:
          "Tidak dapat terhubung ke halaman Google Maps. Klik 'Muat Ulang Tab' lalu tekan Start Scan kembali.",
      });
    }
  };

  const handlePauseScan = async () => {
    const targetTabId = scanTabIdRef.current ?? activeTabId;
    if (targetTabId === null) return;
    const response = await sendToTab(targetTabId, { type: "PAUSE_SCAN" });
    if (!response) {
      scanTabIdRef.current = null;
      setProgress((prev) => ({
        ...prev,
        state: "idle",
        errorMessage: "Koneksi ke tab Google Maps terputus.",
      }));
    }
  };

  const handleResumeScan = async () => {
    const targetTabId = scanTabIdRef.current ?? activeTabId;
    if (targetTabId === null) return;
    const response = await sendToTab(targetTabId, { type: "RESUME_SCAN" });
    if (!response) {
      scanTabIdRef.current = null;
      setProgress((prev) => ({
        ...prev,
        state: "error",
        errorMessage: "Gagal melanjutkan: koneksi ke tab Google Maps terputus.",
      }));
    }
  };

  const handleStopScan = async () => {
    const targetTabId = scanTabIdRef.current ?? activeTabId;
    scanTabIdRef.current = null;
    if (targetTabId !== null) {
      await sendToTab(targetTabId, { type: "STOP_SCAN" });
    }
    setProgress((prev) => ({ ...prev, state: "idle" }));
  };

  const handleClearData = () => {
    if (leads.length === 0) return;
    setLeads([]);
    setTotalScanned(0);
    scanBaseCountRef.current = 0;
    setProgress(INITIAL_SCAN_PROGRESS);
    void saveAppState({ leads: [], totalScanned: 0 });
    showToast("Semua data prospek dibersihkan.");
  };

  const handleDeleteLead = (id: string) => {
    setLeads((prev) => {
      const next = prev.filter((item) => item.id !== id);
      void saveAppState({ leads: next });
      return next;
    });
  };

  const handleOpenGoogleMaps = () => {
    if (typeof chrome !== "undefined" && chrome.tabs?.create) {
      void chrome.tabs.create({ url: "https://www.google.com/maps" });
    } else {
      window.open("https://www.google.com/maps", "_blank", "noopener,noreferrer");
    }
  };

  const handleReloadActiveTab = () => {
    if (activeTabId !== null && typeof chrome !== "undefined" && chrome.tabs?.reload) {
      void chrome.tabs.reload(activeTabId);
      setNeedsTabReload(false);
      setProgress(INITIAL_SCAN_PROGRESS);
    }
  };

  // Hitung statistik & daftar prospek terfilter
  const { noWebsiteCount, socialOnlyCount } = useMemo(() => {
    let noWeb = 0;
    let social = 0;
    for (const lead of leads) {
      if (lead.websiteStatus === "no_website") noWeb += 1;
      else if (lead.websiteStatus === "social_only") social += 1;
    }
    return { noWebsiteCount: noWeb, socialOnlyCount: social };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (filterMode === "no_website" && lead.websiteStatus !== "no_website") {
        return false;
      }
      if (filterMode === "social_only" && lead.websiteStatus !== "social_only") {
        return false;
      }
      if (!q) return true;

      return (
        lead.name.toLowerCase().includes(q) ||
        lead.category.toLowerCase().includes(q) ||
        lead.address.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q)
      );
    });
  }, [leads, filterMode, searchQuery]);

  const handleExportCsv = () => {
    const target = filteredLeads.length > 0 ? filteredLeads : leads;
    if (target.length === 0) return;
    const filename = exportLeadsToCsv(target);
    showToast(`CSV diunduh: ${filename}`);
  };

  const handleExportJson = () => {
    const target = filteredLeads.length > 0 ? filteredLeads : leads;
    if (target.length === 0) return;
    const filename = exportLeadsToJson(target);
    showToast(`JSON diunduh: ${filename}`);
  };

  const isScanActive =
    progress.state === "scrolling" ||
    progress.state === "extracting" ||
    progress.state === "paused";

  const statusMeta = STATE_BADGE_MAP[progress.state];

  return (
    <div className="flex h-screen flex-col bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-white">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-xs font-bold leading-tight text-slate-900">
                MapsLead Finder
              </h1>
              <div className="flex items-center gap-1 text-[10px] text-slate-500">
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                <span>{statusMeta.label}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOutreachModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100"
            title="Ubah template pesan WhatsApp"
          >
            <MessageSquareText className="h-3.5 w-3.5 text-slate-500" />
            <span>Template WA</span>
          </button>
        </div>

        {/* Navigation Tabs: Leads / Settings */}
        <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setActiveView("leads")}
            className={`inline-flex items-center justify-center gap-1.5 rounded py-1 text-xs font-medium transition-colors ${
              activeView === "leads"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Leads</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-600">
              {leads.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView("settings")}
            className={`inline-flex items-center justify-center gap-1.5 rounded py-1 text-xs font-medium transition-colors ${
              activeView === "settings"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Settings</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-3 py-3">
        {activeView === "leads" ? (
          <div className="space-y-3">
            {/* Deteksi Konteks Tab: bukan Google Maps */}
            {!isOnMapsTab && (
              <div className="rounded-md border border-slate-200 bg-white p-3">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <div className="flex-1 space-y-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        Buka Google Maps terlebih dahulu
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                        Tab aktif saat ini bukan halaman Google Maps. Buka Maps,
                        cari kategori bisnis target Anda, lalu tekan Start Scan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenGoogleMaps}
                      className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <span>Buka Google Maps</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Banner Muat Ulang jika tab Maps sudah terbuka sebelum ekstensi aktif */}
            {isOnMapsTab && needsTabReload && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
                <span>
                  Tab Maps perlu dimuat ulang agar scraper aktif di halaman ini.
                </span>
                <button
                  type="button"
                  onClick={handleReloadActiveTab}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-amber-600 px-2 py-1 font-semibold text-white hover:bg-amber-700"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Muat Ulang</span>
                </button>
              </div>
            )}

            {/* Pesan Error / Pemberitahuan */}
            {progress.errorMessage && (
              <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span className="flex-1 leading-snug">{progress.errorMessage}</span>
                <button
                  type="button"
                  onClick={() =>
                    setProgress((prev) => ({
                      ...prev,
                      state: prev.state === "error" ? "idle" : prev.state,
                      errorMessage: undefined,
                    }))
                  }
                  className="text-rose-500 hover:text-rose-800"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* Control Bar */}
            <ControlBar
              scanState={progress.state}
              isOnMapsTab={isOnMapsTab}
              hasLeads={leads.length > 0}
              onStart={() => void handleStartScan()}
              onPause={() => void handlePauseScan()}
              onResume={() => void handleResumeScan()}
              onStop={() => void handleStopScan()}
              onClear={handleClearData}
            />

            {/* Stats Strip */}
            <StatsStrip
              totalScanned={totalScanned}
              noWebsiteCount={noWebsiteCount}
              socialOnlyCount={socialOnlyCount}
              progress={progress}
            />

            {/* Filter Panel & Search */}
            <FilterPanel
              config={config}
              scanMergeMode={scanMergeMode}
              isScanActive={isScanActive}
              filterMode={filterMode}
              searchQuery={searchQuery}
              counts={{
                all: leads.length,
                noWebsite: noWebsiteCount,
                socialOnly: socialOnlyCount,
              }}
              onConfigChange={handleConfigChange}
              onConfigBlur={handleConfigBlur}
              onScanMergeModeChange={handleScanMergeModeChange}
              onFilterModeChange={setFilterMode}
              onSearchQueryChange={setSearchQuery}
            />

            {/* Daftar Prospek */}
            <LeadList
              leads={filteredLeads}
              totalStoredCount={leads.length}
              outreachTemplate={outreachTemplate}
              onDeleteLead={handleDeleteLead}
            />
          </div>
        ) : (
          /* Tab Settings */
          <div className="space-y-3">
            <section className="rounded-md border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xs font-semibold text-slate-900">
                    Template Pesan WhatsApp
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Otomatis mengisi pesan saat tombol WhatsApp diklik.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOutreachModalOpen(true)}
                  className="rounded-md bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                >
                  Ubah Template
                </button>
              </div>

              <div className="mt-2.5 rounded border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Template Aktif
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-700">
                  {outreachTemplate}
                </p>
              </div>

              <div className="mt-2 rounded border border-slate-200 bg-white p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Contoh Hasil Render
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-600">
                  {renderOutreachMessage(
                    outreachTemplate,
                    leads[0] ?? {
                      name: "Klinik Gigi Sehat",
                      category: "Klinik Gigi",
                    },
                  )}
                </p>
              </div>
            </section>

            <section className="rounded-md border border-slate-200 bg-white p-3">
              <h2 className="text-xs font-semibold text-slate-900">
                Perilaku Pencarian Ulang
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Pilih apakah hasil scan baru digabungkan dengan daftar lama (otomatis
                bebas duplikat) atau menggantikan data sebelumnya.
              </p>

              <div className="mt-2.5 space-y-1.5 text-xs">
                <label className="flex cursor-pointer items-start gap-2 rounded border border-slate-200 p-2 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="scanMergeMode"
                    checked={scanMergeMode === "merge"}
                    onChange={() => handleScanMergeModeChange("merge")}
                    className="mt-0.5 text-slate-900"
                  />
                  <div>
                    <div className="font-medium text-slate-800">
                      Gabungkan hasil (tanpa duplikat)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Cocok untuk memindai beberapa kata kunci atau kota sekaligus.
                    </div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2 rounded border border-slate-200 p-2 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="scanMergeMode"
                    checked={scanMergeMode === "replace"}
                    onChange={() => handleScanMergeModeChange("replace")}
                    className="mt-0.5 text-slate-900"
                  />
                  <div>
                    <div className="font-medium text-slate-800">
                      Bersihkan data lama sebelum scan baru
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Mulai daftar baru yang bersih setiap kali menekan Start Scan.
                    </div>
                  </div>
                </label>
              </div>
            </section>

            <section className="rounded-md border border-slate-200 bg-white p-3">
              <h2 className="text-xs font-semibold text-slate-900">
                Tips Mendapatkan Klien Lebih Efektif
              </h2>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-slate-600">
                <li>
                  Gunakan kata kunci spesifik + lokasi (contoh:{" "}
                  <code className="rounded bg-slate-100 px-1">kontraktor rumah Sleman</code>{" "}
                  atau{" "}
                  <code className="rounded bg-slate-100 px-1">klinik kecantikan Bandung</code>).
                </li>
                <li>
                  Atur <strong>Min Reviews</strong> ke 5–10 agar fokus pada bisnis yang
                  sudah aktif dan memiliki pelanggan tetap.
                </li>
                <li>
                  Pertahankan jeda 1500–3000 ms agar pemindaian tetap stabil dan alami.
                </li>
              </ul>
            </section>
          </div>
        )}
      </main>

      {/* Footer Ekspor */}
      <footer className="shrink-0 border-t border-slate-200 bg-white px-3 py-2">
        {toastMessage && (
          <div className="mb-2 rounded bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white">
            {toastMessage}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            Menampilkan{" "}
            <strong className="font-semibold tabular-nums text-slate-800">
              {filteredLeads.length}
            </strong>{" "}
            dari {leads.length}
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={leads.length === 0}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
              title="Ekspor ke CSV (UTF-8 BOM, rapi di Excel & Google Sheets)"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              disabled={leads.length === 0}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
              title="Ekspor ke JSON terformat rapi"
            >
              <FileJson className="h-3.5 w-3.5" />
              <span>JSON</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Modal Template Outreach WhatsApp */}
      <OutreachModal
        isOpen={isOutreachModalOpen}
        template={outreachTemplate}
        sampleLead={leads[0]}
        onSave={handleTemplateSave}
        onClose={() => setIsOutreachModalOpen(false)}
      />
    </div>
  );
}
