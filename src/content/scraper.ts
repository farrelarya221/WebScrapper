import { classifyWebsite } from "../utils/classifier";
import {
  createLeadId,
  extractPlaceHexId,
  makeNameAddressKey,
  normalizeMapsUrl,
} from "../utils/dedupe";
import { normalizePhoneToWaLink } from "../utils/phone";
import {
  INITIAL_SCAN_PROGRESS,
  sanitizeScanConfig,
  type BusinessLead,
  type ExtensionMessage,
  type ScanConfig,
  type ScanProgress,
  type StatusResponse,
} from "../utils/types";
import {
  MAPS_SELECTORS,
  extractAddress,
  extractBusinessName,
  extractCategory,
  extractPhone,
  extractRatingAndReviews,
  extractWebsite,
  findBackToResultsButton,
  findDetailPanelRoot,
  findFeedElement,
  hasDetailInfoHydrated,
  hasReachedEndOfList,
  isFeedVisible,
} from "./selectors";

interface TargetListing {
  normalizedUrl: string;
  rawHref: string;
  placeHex: string | null;
  label: string;
}

declare global {
  interface Window {
    __MAPSLEAD_SCRAPER_READY__?: boolean;
  }
}

const DETAIL_LOAD_TIMEOUT_MS = 8000;
const DETAIL_HYDRATE_WAIT_MS = 1600;
const DETAIL_SETTLE_DELAY_MS = 350;
const BACK_TO_FEED_TIMEOUT_MS = 6000;
const MAX_STAGNANT_SCROLLS = 4;

let isRunning = false;
let isPaused = false;
let isStopped = false;
let currentProgress: ScanProgress = { ...INITIAL_SCAN_PROGRESS };

/**
 * Mengirim pesan ke Side Panel / Runtime dengan aman agar tidak melempar error
 * saat Side Panel ditutup atau berpindah tab.
 */
function safeSendMessage(message: ExtensionMessage): void {
  try {
    if (typeof chrome !== "undefined" && chrome.runtime?.id) {
      chrome.runtime.sendMessage(message).catch(() => {
        // Side panel mungkin sedang tertutup; abaikan dengan aman
      });
    }
  } catch {
    // Abaikan error konteks ekstensi yang terputus
  }
}

function updateProgress(patch: Partial<ScanProgress>): void {
  currentProgress = {
    ...currentProgress,
    ...patch,
  };
  safeSendMessage({
    type: "PROGRESS_UPDATE",
    progress: { ...currentProgress },
  });
}

function getRandomDelay(minMs: number, maxMs: number): number {
  const safeMin = Math.max(200, minMs);
  const safeMax = Math.max(safeMin, maxMs);
  return Math.floor(safeMin + Math.random() * (safeMax - safeMin + 1));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/**
 * Menunggu selama status jeda (paused) aktif, dan langsung berhenti jika isStopped true.
 */
async function waitWhilePaused(): Promise<boolean> {
  while (isPaused && !isStopped) {
    await sleep(150);
  }
  return !isStopped;
}

/**
 * Jeda yang dapat diinterupsi cepat (< 100ms) ketika pengguna menekan Pause atau Stop.
 */
async function sleepInterruptible(totalMs: number): Promise<boolean> {
  let elapsed = 0;
  const step = 100;
  while (elapsed < totalMs) {
    if (isStopped) return false;
    if (isPaused) {
      const canContinue = await waitWhilePaused();
      if (!canContinue) return false;
    }
    const remaining = totalMs - elapsed;
    await sleep(Math.min(step, remaining));
    elapsed += step;
  }
  return !isStopped;
}

/**
 * Membaca seluruh tautan bisnis unik dari feed Google Maps saat ini.
 */
function collectAnchorsFromFeed(
  collectedMap: Map<string, TargetListing>,
  maxResults: number,
): number {
  const anchors = document.querySelectorAll<HTMLAnchorElement>(
    MAPS_SELECTORS.placeLinksInFeed,
  );
  let newlyAdded = 0;

  for (const anchor of anchors) {
    if (collectedMap.size >= maxResults) break;

    const rawHref = anchor.href || anchor.getAttribute("href") || "";
    if (!rawHref.includes("/maps/place/")) continue;

    const normalizedUrl = normalizeMapsUrl(rawHref);
    if (!normalizedUrl) continue;

    const placeHex = extractPlaceHexId(rawHref);
    const dedupeKey = placeHex ? `hex:${placeHex}` : normalizedUrl;

    if (!collectedMap.has(dedupeKey)) {
      collectedMap.set(dedupeKey, {
        normalizedUrl,
        rawHref,
        placeHex,
        label: (anchor.getAttribute("aria-label") || anchor.textContent || "").trim(),
      });
      newlyAdded += 1;
    }
  }

  return newlyAdded;
}

/**
 * Tahap 1: Menggulir div[role="feed"] secara bertahap untuk mengumpulkan URL bisnis.
 */
async function collectFeedTargets(
  feed: HTMLElement,
  config: ScanConfig,
): Promise<TargetListing[]> {
  const collectedMap = new Map<string, TargetListing>();
  let stagnantScrolls = 0;

  updateProgress({
    state: "scrolling",
    collectedUrls: 0,
    processedCount: 0,
    totalTargets: 0,
    matchedLeads: 0,
    errorMessage: undefined,
  });

  while (!isStopped) {
    const canContinue = await waitWhilePaused();
    if (!canContinue) break;

    const added = collectAnchorsFromFeed(collectedMap, config.maxResults);
    updateProgress({
      state: isPaused ? "paused" : "scrolling",
      collectedUrls: collectedMap.size,
    });

    if (collectedMap.size >= config.maxResults) {
      break;
    }

    if (hasReachedEndOfList(feed)) {
      break;
    }

    if (added === 0) {
      stagnantScrolls += 1;
      if (stagnantScrolls >= MAX_STAGNANT_SCROLLS) {
        break;
      }
    } else {
      stagnantScrolls = 0;
    }

    // Gulir container feed ke bawah untuk memicu lazy-loading Google Maps
    const prevScrollTop = feed.scrollTop;
    feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });
    await sleep(150);
    if (feed.scrollTop === prevScrollTop) {
      feed.scrollTop = feed.scrollHeight;
    }

    const delayMs = getRandomDelay(config.minDelayMs, config.maxDelayMs);
    const stillActive = await sleepInterruptible(delayMs);
    if (!stillActive) break;
  }

  return Array.from(collectedMap.values());
}

/**
 * Kembali dari panel detail bisnis ke daftar hasil (div[role="feed"]).
 * Penting pada tampilan layar sempit (misalnya saat Chrome Side Panel terbuka)
 * di mana Google Maps menggantikan daftar hasil dengan panel detail.
 */
async function ensureFeedVisible(): Promise<boolean> {
  if (
    isFeedVisible() &&
    document.querySelectorAll(MAPS_SELECTORS.placeLinksInFeed).length > 0
  ) {
    return true;
  }

  const backBtn = findBackToResultsButton();
  let usedHistoryFallback = false;

  if (backBtn) {
    backBtn.click();
  } else if (window.location.href.includes("/maps/place/")) {
    window.history.back();
    usedHistoryFallback = true;
  } else {
    return isFeedVisible();
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < BACK_TO_FEED_TIMEOUT_MS) {
    if (isStopped) return false;

    if (
      isFeedVisible() &&
      document.querySelectorAll(MAPS_SELECTORS.placeLinksInFeed).length > 0
    ) {
      await sleepInterruptible(250);
      return true;
    }

    // Jika klik tombol back belum memicu perpindahan setelah 2.2 detik, coba history.back sekali
    if (
      !usedHistoryFallback &&
      Date.now() - startedAt > 2200 &&
      window.location.href.includes("/maps/place/")
    ) {
      usedHistoryFallback = true;
      window.history.back();
    }

    await sleep(120);
  }

  return isFeedVisible();
}

/**
 * Menemukan ulang elemen anchor di DOM feed untuk target tertentu.
 */
function findMatchingAnchorInFeed(target: TargetListing): HTMLAnchorElement | null {
  const anchors = document.querySelectorAll<HTMLAnchorElement>(
    MAPS_SELECTORS.placeLinksInFeed,
  );

  for (const anchor of anchors) {
    const href = anchor.href || anchor.getAttribute("href") || "";
    if (!href) continue;

    if (target.placeHex) {
      const hex = extractPlaceHexId(href);
      if (hex && hex === target.placeHex) return anchor;
    }

    if (normalizeMapsUrl(href) === target.normalizedUrl) {
      return anchor;
    }
  }

  // Fallback cocokkan berdasarkan aria-label jika URL sedikit berubah
  if (target.label) {
    const targetLabelLower = target.label.toLowerCase();
    for (const anchor of anchors) {
      const label = (anchor.getAttribute("aria-label") || "").trim().toLowerCase();
      if (label && label === targetLabelLower) {
        return anchor;
      }
    }
  }

  return null;
}

/**
 * Mencari anchor target di dalam feed; jika tidak langsung terlihat (misalnya scroll feed
 * ter-reset saat kembali dari halaman detail), gulir feed secara bertahap sampai ketemu.
 */
async function findOrScrollToAnchorInFeed(
  target: TargetListing,
): Promise<HTMLAnchorElement | null> {
  const immediate = findMatchingAnchorInFeed(target);
  if (immediate) return immediate;

  const feed = findFeedElement();
  if (!feed || !isFeedVisible()) return null;

  let wrappedToTop = false;
  const maxScrollAttempts = 30;

  for (let step = 0; step < maxScrollAttempts; step += 1) {
    if (isStopped) return null;
    const canContinue = await waitWhilePaused();
    if (!canContinue) return null;

    const found = findMatchingAnchorInFeed(target);
    if (found) return found;

    const beforeTop = feed.scrollTop;
    const increment = Math.max(450, Math.floor(feed.clientHeight * 0.85));
    feed.scrollTop = Math.min(feed.scrollHeight, beforeTop + increment);
    await sleep(220);

    const afterFound = findMatchingAnchorInFeed(target);
    if (afterFound) return afterFound;

    const atBottom =
      feed.scrollTop === beforeTop ||
      feed.scrollTop + feed.clientHeight >= feed.scrollHeight - 4;

    if (atBottom) {
      if (!wrappedToTop && beforeTop > 0) {
        // Coba cari dari paling atas sekali jika posisi awal tadi sudah di bawah target
        wrappedToTop = true;
        feed.scrollTop = 0;
        await sleep(220);
      } else if (hasReachedEndOfList(feed)) {
        break;
      } else {
        // Beri waktu tambahan kalau feed sedang lazy-load item tambahan
        await sleep(450);
        const lazyFound = findMatchingAnchorInFeed(target);
        if (lazyFound) return lazyFound;
        if (feed.scrollTop + feed.clientHeight >= feed.scrollHeight - 4) {
          break;
        }
      }
    }
  }

  return findMatchingAnchorInFeed(target);
}

/**
 * Menunggu hingga heading h1 dan detail bisnis di panel detail selesai dimuat (timeout maks 8 detik).
 */
async function waitForDetailPanelReady(
  previousName: string,
  target: TargetListing,
): Promise<Element | null> {
  const startedAt = Date.now();
  const expectedLower = target.label.toLowerCase();

  while (Date.now() - startedAt < DETAIL_LOAD_TIMEOUT_MS) {
    if (isStopped) return null;

    const root = findDetailPanelRoot();
    if (root) {
      const currentName = extractBusinessName(root);
      const currentHex = extractPlaceHexId(window.location.href);

      if (currentName) {
        const nameChanged = currentName !== previousName;
        const hexMatched = Boolean(target.placeHex && currentHex === target.placeHex);
        const labelMatched =
          Boolean(expectedLower) &&
          currentName.toLowerCase() === expectedLower &&
          Date.now() - startedAt >= 400;

        if (nameChanged || hexMatched || labelMatched) {
          // Tunggu sampai baris info (alamat/telepon/website/kategori) selesai ter-hydrate
          const hydrateStart = Date.now();
          while (Date.now() - hydrateStart < DETAIL_HYDRATE_WAIT_MS) {
            if (isStopped) return null;
            const liveRoot = findDetailPanelRoot() ?? root;
            if (hasDetailInfoHydrated(liveRoot)) {
              break;
            }
            await sleep(100);
          }

          await sleepInterruptible(DETAIL_SETTLE_DELAY_MS);
          return findDetailPanelRoot() ?? root;
        }
      }
    }

    await sleep(120);
  }

  return findDetailPanelRoot();
}

/**
 * Mengekstrak seluruh field BusinessLead dari panel detail aktif.
 */
function extractLeadFromDetailPanel(
  detailRoot: Element | null,
  fallbackMapsUrl: string,
): BusinessLead | null {
  if (!detailRoot) return null;

  const name = extractBusinessName(detailRoot);
  if (!name) return null;

  const category = extractCategory(detailRoot);
  const { rating, reviewCount } = extractRatingAndReviews(detailRoot);
  const address = extractAddress(detailRoot);
  const phone = extractPhone(detailRoot);
  const website = extractWebsite(detailRoot);
  const websiteStatus = classifyWebsite(website);
  const waLink = normalizePhoneToWaLink(phone);

  const currentUrl = window.location.href.includes("/maps/place/")
    ? window.location.href
    : fallbackMapsUrl;
  const mapsUrl = normalizeMapsUrl(currentUrl) || fallbackMapsUrl;
  const id = createLeadId(mapsUrl, name, address);

  return {
    id,
    name,
    category,
    rating,
    reviewCount,
    phone,
    waLink,
    address,
    website,
    websiteStatus,
    mapsUrl,
    scrapedAt: new Date().toISOString(),
  };
}

/**
 * Memeriksa apakah prospek lolos kriteria filter konfigurasi pengguna.
 */
function matchesFilterConfig(lead: BusinessLead, config: ScanConfig): boolean {
  if (lead.reviewCount < config.minReviews) {
    return false;
  }
  if (lead.websiteStatus === "no_website") {
    return true;
  }
  if (lead.websiteStatus === "social_only" && config.includeSocialOnly) {
    return true;
  }
  return false;
}

/**
 * Orkestrasi utama proses pemindaian Google Maps (Tahap 1 & Tahap 2).
 */
async function runScan(rawConfig: ScanConfig): Promise<void> {
  if (isRunning) return;

  const config = sanitizeScanConfig(rawConfig);
  isRunning = true;
  isPaused = false;
  isStopped = false;

  const seenIds = new Set<string>();
  const seenNameAddress = new Set<string>();

  try {
    const feed = findFeedElement();

    // Mode bisnis tunggal: tidak ada div[role="feed"], tetapi URL berada di /maps/place/
    if (!feed) {
      if (window.location.href.includes("/maps/place/")) {
        updateProgress({
          state: "extracting",
          collectedUrls: 1,
          processedCount: 0,
          totalTargets: 1,
          matchedLeads: 0,
          errorMessage: undefined,
        });

        await sleepInterruptible(250);
        if (isStopped) {
          updateProgress({ state: "idle" });
          return;
        }

        const detailRoot = findDetailPanelRoot();
        const lead = extractLeadFromDetailPanel(detailRoot, window.location.href);

        let matchedLeads = 0;
        if (lead && matchesFilterConfig(lead, config)) {
          matchedLeads = 1;
          safeSendMessage({ type: "LEAD_FOUND", lead });
        }

        const finalProgress: ScanProgress = {
          state: "completed",
          collectedUrls: 1,
          processedCount: 1,
          totalTargets: 1,
          matchedLeads,
        };
        currentProgress = finalProgress;
        safeSendMessage({ type: "SCAN_FINISHED", progress: finalProgress });
        return;
      }

      const errorMessage =
        "Daftar hasil pencarian tidak ditemukan. Ketik kata kunci bisnis di Google Maps terlebih dahulu (misal: 'klinik gigi Yogyakarta') lalu klik Start Scan.";
      const errorProgress: ScanProgress = {
        ...INITIAL_SCAN_PROGRESS,
        state: "error",
        errorMessage,
      };
      currentProgress = errorProgress;
      safeSendMessage({
        type: "SCAN_ERROR",
        errorMessage,
        progress: errorProgress,
      });
      return;
    }

    // Tahap 1: Kumpulkan daftar listing dari feed
    const targets = await collectFeedTargets(feed, config);

    if (isStopped) {
      updateProgress({ state: "idle" });
      return;
    }

    if (targets.length === 0) {
      const errorMessage =
        "Tidak ada listing bisnis yang ditemukan di daftar hasil. Pastikan pencarian Google Maps menampilkan daftar tempat.";
      const errorProgress: ScanProgress = {
        ...INITIAL_SCAN_PROGRESS,
        state: "error",
        errorMessage,
      };
      currentProgress = errorProgress;
      safeSendMessage({
        type: "SCAN_ERROR",
        errorMessage,
        progress: errorProgress,
      });
      return;
    }

    // Tahap 2: Ekstraksi detail tiap bisnis
    updateProgress({
      state: "extracting",
      collectedUrls: targets.length,
      totalTargets: targets.length,
      processedCount: 0,
      matchedLeads: 0,
    });

    let processedCount = 0;
    let matchedLeads = 0;

    for (let i = 0; i < targets.length; i += 1) {
      if (isStopped) break;
      const canContinue = await waitWhilePaused();
      if (!canContinue) break;

      // Pastikan daftar feed tampil (otomatis klik Kembali jika sedang di layar detail mode sempit)
      const feedReady = await ensureFeedVisible();
      if (isStopped) break;

      const target = targets[i];
      const anchor = feedReady ? await findOrScrollToAnchorInFeed(target) : null;
      if (isStopped) break;

      if (anchor) {
        const previousRoot = findDetailPanelRoot();
        const previousName = extractBusinessName(previousRoot);

        anchor.scrollIntoView({ behavior: "smooth", block: "center" });
        await sleep(150);
        anchor.click();

        const detailRoot = await waitForDetailPanelReady(previousName, target);
        if (isStopped) break;

        const lead = extractLeadFromDetailPanel(detailRoot, target.normalizedUrl);
        processedCount += 1;

        if (lead) {
          const pairKey = makeNameAddressKey(lead.name, lead.address);
          const isDuplicate =
            seenIds.has(lead.id) ||
            (Boolean(lead.address) && Boolean(pairKey) && seenNameAddress.has(pairKey));

          if (!isDuplicate) {
            seenIds.add(lead.id);
            if (lead.address && pairKey) {
              seenNameAddress.add(pairKey);
            }

            if (matchesFilterConfig(lead, config)) {
              matchedLeads += 1;
              safeSendMessage({ type: "LEAD_FOUND", lead });
            }
          }
        }

        // Pada layar sempit (side panel terbuka), klik Kembali otomatis agar siap untuk item berikutnya
        if (i < targets.length - 1 && !isStopped && !isFeedVisible()) {
          await ensureFeedVisible();
        }
      } else {
        // Anchor tidak lagi ditemukan di DOM feed; tetap lanjut tanpa crash
        processedCount += 1;
      }

      updateProgress({
        state: isPaused ? "paused" : "extracting",
        processedCount,
        matchedLeads,
      });

      // Jeda acak sebelum membuka kartu bisnis berikutnya
      if (i < targets.length - 1 && !isStopped) {
        const delayMs = getRandomDelay(config.minDelayMs, config.maxDelayMs);
        const stillActive = await sleepInterruptible(delayMs);
        if (!stillActive) break;
      }
    }

    if (isStopped) {
      updateProgress({ state: "idle" });
      return;
    }

    const finalProgress: ScanProgress = {
      state: "completed",
      collectedUrls: targets.length,
      processedCount,
      totalTargets: targets.length,
      matchedLeads,
    };
    currentProgress = finalProgress;
    safeSendMessage({ type: "SCAN_FINISHED", progress: finalProgress });
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan tidak terduga saat memindai halaman Google Maps.";
    const errorProgress: ScanProgress = {
      ...currentProgress,
      state: "error",
      errorMessage: message,
    };
    currentProgress = errorProgress;
    safeSendMessage({
      type: "SCAN_ERROR",
      errorMessage: message,
      progress: errorProgress,
    });
  } finally {
    isRunning = false;
    isPaused = false;
  }
}

/**
 * Inisialisasi listener pesan dari Side Panel (idempotent agar tidak duplikat).
 */
function initializeScraper(): void {
  if (window.__MAPSLEAD_SCRAPER_READY__) return;
  window.__MAPSLEAD_SCRAPER_READY__ = true;

  chrome.runtime.onMessage.addListener(
    (
      message: ExtensionMessage,
      _sender: chrome.runtime.MessageSender,
      sendResponse: (response?: StatusResponse) => void,
    ) => {
      switch (message.type) {
        case "START_SCAN": {
          if (!isRunning) {
            void runScan(message.config);
          }
          sendResponse({ ok: true, progress: { ...currentProgress } });
          return false;
        }

        case "PAUSE_SCAN": {
          if (isRunning && !isPaused) {
            isPaused = true;
            updateProgress({ state: "paused" });
          }
          sendResponse({ ok: true, progress: { ...currentProgress } });
          return false;
        }

        case "RESUME_SCAN": {
          if (isRunning && isPaused) {
            isPaused = false;
            const resumedState =
              currentProgress.totalTargets > 0 ? "extracting" : "scrolling";
            updateProgress({ state: resumedState });
          }
          sendResponse({ ok: true, progress: { ...currentProgress } });
          return false;
        }

        case "STOP_SCAN": {
          isStopped = true;
          isPaused = false;
          if (!isRunning) {
            updateProgress({ state: "idle" });
          }
          sendResponse({ ok: true, progress: { ...currentProgress } });
          return false;
        }

        case "GET_STATUS": {
          sendResponse({ ok: true, progress: { ...currentProgress } });
          return false;
        }

        default:
          return false;
      }
    },
  );
}

initializeScraper();
