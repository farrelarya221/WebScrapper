import { cleanWebsiteUrl } from "../utils/classifier";

/**
 * Kumpulan selector utama + fallback untuk Google Maps (Bahasa Indonesia & Inggris).
 * Memprioritaskan atribut semantik (role, data-item-id, aria-label, href)
 * agar tahan terhadap perubahan class CSS acak di Google Maps.
 */
export const MAPS_SELECTORS = {
  feed: 'div[role="feed"]',
  placeLinksInFeed: 'div[role="feed"] a[href*="/maps/place/"]',
  mainPanels: 'div[role="main"]',

  backToResults: [
    'button[jsaction*="omnibox.back"]',
    'button[jsaction*="pane.back"]',
    'button[aria-label="Kembali"]',
    'button[aria-label="Back"]',
    'button[data-tooltip="Kembali"]',
    'button[data-tooltip="Back"]',
    'button[aria-label^="Kembali"]',
    'button[aria-label^="Back"]',
    "button.hYBOP",
    'button[jsaction*="back"]',
  ],

  businessName: [
    "h1.DUwDvf",
    'h1[class*="fontHeadlineLarge"]',
    'div[role="main"] h1',
    "h1",
  ],

  category: [
    'button[jsaction*="category"]',
    "button.DkEaL",
    "span.DkEaL",
  ],

  ratingContainer: [
    "div.F7nice",
    'div[jsaction*="pane.rating"]',
  ],

  address: [
    'button[data-item-id="address"]',
    'button[aria-label^="Alamat:"]',
    'button[aria-label^="Address:"]',
    '[data-tooltip*="alamat" i]',
    '[data-tooltip*="address" i]',
  ],

  phone: [
    'button[data-item-id^="phone:tel:"]',
    'a[href^="tel:"]',
    'button[aria-label^="Telepon:"]',
    'button[aria-label^="Phone:"]',
  ],

  website: [
    'a[data-item-id="authority"]',
    'button[data-item-id="authority"]',
    'a[aria-label^="Situs Web:"]',
    'a[aria-label^="Website:"]',
  ],

  itemTextNode: ".Io6YTe",
} as const;

export const END_OF_LIST_PHRASES: readonly string[] = [
  "anda telah mencapai akhir daftar",
  "you've reached the end of the list",
  "reached the end of the list",
];

const IGNORED_HEADING_NAMES = new Set([
  "hasil",
  "results",
  "google maps",
  "pencarian",
  "search",
]);

function cleanText(value: string | null | undefined): string {
  if (!value) return "";
  return value.replace(/\s+/g, " ").trim();
}

function queryFirst(root: ParentNode, selectors: readonly string[]): Element | null {
  for (const selector of selectors) {
    try {
      const el = root.querySelector(selector);
      if (el) return el;
    } catch {
      // Abaikan selector yang tidak didukung browser
    }
  }
  return null;
}

/**
 * Memeriksa apakah elemen DOM benar-benar terlihat di layar (bukan display:none / ukuran 0).
 */
export function isElementVisible(el: Element | null): boolean {
  if (!el || !el.isConnected) return false;
  if (!(el instanceof HTMLElement)) return true;

  const style = window.getComputedStyle(el);
  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    style.opacity === "0"
  ) {
    return false;
  }

  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * Menemukan elemen feed daftar hasil pencarian Google Maps.
 */
export function findFeedElement(): HTMLElement | null {
  return document.querySelector<HTMLElement>(MAPS_SELECTORS.feed);
}

/**
 * Memeriksa apakah feed daftar hasil sedang tampil (tidak tertutup panel detail pada layar sempit).
 */
export function isFeedVisible(): boolean {
  const feed = findFeedElement();
  if (!feed || !isElementVisible(feed)) return false;
  const rect = feed.getBoundingClientRect();
  return rect.width > 80 && rect.height > 80;
}

/**
 * Menemukan tombol "Kembali" / "Back" (ikon panah kiri di kiri atas)
 * untuk kembali dari detail bisnis ke daftar hasil pencarian.
 */
export function findBackToResultsButton(): HTMLButtonElement | null {
  for (const selector of MAPS_SELECTORS.backToResults) {
    try {
      const candidates = document.querySelectorAll<HTMLButtonElement>(selector);
      for (const btn of candidates) {
        if (!isElementVisible(btn)) continue;
        const aria = (btn.getAttribute("aria-label") || "").toLowerCase();
        const tooltip = (btn.getAttribute("data-tooltip") || "").toLowerCase();
        const combined = `${aria} ${tooltip}`;
        // Abaikan tombol "Kembali ke atas" / "Back to top" dan panah galeri foto
        if (
          combined.includes("ke atas") ||
          combined.includes("to top") ||
          combined.includes("sebelumnya") ||
          combined.includes("previous")
        ) {
          continue;
        }
        // Tombol Kembali utama selalu berada di area header kiri atas
        const rect = btn.getBoundingClientRect();
        if (rect.top > 180) continue;
        return btn;
      }
    } catch {
      // Abaikan selector yang tidak didukung
    }
  }
  return null;
}

/**
 * Memeriksa apakah daftar hasil di feed sudah mencapai penanda akhir daftar (ID & EN).
 */
export function hasReachedEndOfList(feed: HTMLElement): boolean {
  const rawText = (feed.innerText || feed.textContent || "").toLowerCase();
  return END_OF_LIST_PHRASES.some((phrase) => rawText.includes(phrase));
}

/**
 * Memeriksa apakah teks heading merupakan nama bisnis valid (bukan header daftar "Hasil"/"Results").
 */
export function isValidBusinessHeading(text: string): boolean {
  const normalized = cleanText(text).toLowerCase();
  if (!normalized) return false;
  return !IGNORED_HEADING_NAMES.has(normalized);
}

/**
 * Menemukan panel detail bisnis yang sedang terbuka (bukan panel feed daftar pencarian).
 */
export function findDetailPanelRoot(): Element | null {
  const mains = Array.from(document.querySelectorAll(MAPS_SELECTORS.mainPanels));

  // Prioritas 1: div[role="main"] yang terlihat, TIDAK memuat feed, dan punya heading bisnis valid
  const dedicatedDetail = mains.find((panel) => {
    if (!isElementVisible(panel)) return false;
    if (panel.querySelector(MAPS_SELECTORS.feed)) return false;
    const h1 = queryFirst(panel, MAPS_SELECTORS.businessName);
    return isValidBusinessHeading(h1?.textContent || "");
  });
  if (dedicatedDetail) return dedicatedDetail;

  // Prioritas 2: h1.DUwDvf yang terlihat langsung dan container main terdekatnya
  const headings = Array.from(document.querySelectorAll("h1.DUwDvf"));
  for (const heading of headings) {
    if (!isElementVisible(heading)) continue;
    if (!isValidBusinessHeading(heading.textContent || "")) continue;
    return heading.closest(MAPS_SELECTORS.mainPanels) ?? heading.parentElement;
  }

  // Prioritas 3: div[role="main"] mana pun yang memiliki heading bisnis valid
  return (
    mains.find((panel) => {
      if (panel.querySelector(MAPS_SELECTORS.feed)) return false;
      const h1 = panel.querySelector("h1");
      return isValidBusinessHeading(h1?.textContent || "");
    }) ?? null
  );
}

/**
 * Memeriksa apakah konten info detail (alamat/telepon/website/kategori/rating) sudah mulai ter-render.
 */
export function hasDetailInfoHydrated(root: ParentNode | null): boolean {
  if (!root) return false;
  return Boolean(
    queryFirst(root, MAPS_SELECTORS.address) ||
      queryFirst(root, MAPS_SELECTORS.phone) ||
      queryFirst(root, MAPS_SELECTORS.website) ||
      queryFirst(root, MAPS_SELECTORS.category) ||
      queryFirst(root, MAPS_SELECTORS.ratingContainer),
  );
}

/**
 * Mengekstrak nama bisnis dari panel detail.
 */
export function extractBusinessName(root: ParentNode | null): string {
  if (!root) return "";
  const el = queryFirst(root, MAPS_SELECTORS.businessName);
  const text = cleanText(el?.textContent);
  return isValidBusinessHeading(text) ? text : "";
}

/**
 * Mengekstrak kategori bisnis dari panel detail.
 */
export function extractCategory(root: ParentNode | null): string {
  if (!root) return "";
  const el = queryFirst(root, MAPS_SELECTORS.category);
  return cleanText(el?.textContent);
}

/**
 * Mem-parsing angka rating (desimal titik/koma) dan jumlah ulasan dari teks + aria-label.
 * Dijamin tidak pernah menghasilkan NaN.
 */
export function parseRatingAndReviews(
  combinedText: string,
  ariaLabels: readonly string[] = [],
): { rating: number | null; reviewCount: number } {
  let rating: number | null = null;
  let reviewCount = 0;

  const text = cleanText(combinedText);

  // 1. Parsing rating dari teks utama (misal "4,8 (1.234)" atau "4.7 (85)")
  const ratingFromText = text.match(/(?:^|\s)([1-5](?:[.,]\d)?)(?=\s|$|\()/);
  if (ratingFromText?.[1]) {
    const parsed = Number.parseFloat(ratingFromText[1].replace(",", "."));
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 5) {
      rating = parsed;
    }
  }

  // Fallback rating dari aria-label (misal "4,8 bintang" atau "4.8 stars")
  if (rating === null) {
    for (const label of ariaLabels) {
      const m = label.match(/([1-5](?:[.,]\d)?)\s*(?:bintang|stars?)/i);
      if (m?.[1]) {
        const parsed = Number.parseFloat(m[1].replace(",", "."));
        if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 5) {
          rating = parsed;
          break;
        }
      }
    }
  }

  // 2. Parsing jumlah ulasan dari aria-label terlebih dahulu (lebih akurat untuk angka ribuan)
  for (const label of ariaLabels) {
    const m = label.match(/([\d.,\s]+)\s*(?:ulasan|reviews?)/i);
    if (m?.[1]) {
      const digitsOnly = m[1].replace(/[^\d]/g, "");
      if (digitsOnly) {
        const parsed = Number.parseInt(digitsOnly, 10);
        if (Number.isFinite(parsed) && parsed >= 0) {
          reviewCount = parsed;
          break;
        }
      }
    }
  }

  // Fallback ulasan dari angka di dalam tanda kurung "(1.234)" atau "(42)"
  if (reviewCount === 0 && text) {
    const parenMatch = text.match(/\(\s*([\d.,\s]+)\s*\)/);
    if (parenMatch?.[1]) {
      const digitsOnly = parenMatch[1].replace(/[^\d]/g, "");
      if (digitsOnly) {
        const parsed = Number.parseInt(digitsOnly, 10);
        if (Number.isFinite(parsed) && parsed >= 0) {
          reviewCount = parsed;
        }
      }
    }
  }

  return { rating, reviewCount };
}

/**
 * Mengekstrak rating dan jumlah ulasan dari elemen panel detail.
 */
export function extractRatingAndReviews(root: ParentNode | null): {
  rating: number | null;
  reviewCount: number;
} {
  if (!root) return { rating: null, reviewCount: 0 };

  const container = queryFirst(root, MAPS_SELECTORS.ratingContainer);
  if (!container) {
    const starEl = root.querySelector(
      '[role="img"][aria-label*="bintang" i], [role="img"][aria-label*="star" i]',
    );
    if (!starEl) return { rating: null, reviewCount: 0 };
    const aria = starEl.getAttribute("aria-label") || "";
    return parseRatingAndReviews(starEl.parentElement?.textContent || "", [aria]);
  }

  const ariaLabels: string[] = [];
  const containerAria = container.getAttribute("aria-label");
  if (containerAria) ariaLabels.push(containerAria);

  container.querySelectorAll("[aria-label]").forEach((node) => {
    const label = node.getAttribute("aria-label");
    if (label) ariaLabels.push(label);
  });

  return parseRatingAndReviews(container.textContent || "", ariaLabels);
}

/**
 * Mengekstrak alamat bisnis dari panel detail.
 */
export function extractAddress(root: ParentNode | null): string {
  if (!root) return "";
  const el = queryFirst(root, MAPS_SELECTORS.address);
  if (!el) return "";

  const innerText = cleanText(el.querySelector(MAPS_SELECTORS.itemTextNode)?.textContent);
  if (innerText) return innerText;

  const aria = cleanText(el.getAttribute("aria-label"));
  if (aria) {
    return cleanText(aria.replace(/^(Alamat|Address)\s*:\s*/i, ""));
  }

  return cleanText(el.textContent);
}

/**
 * Mengekstrak nomor telepon bisnis dari panel detail.
 */
export function extractPhone(root: ParentNode | null): string {
  if (!root) return "";
  const el = queryFirst(root, MAPS_SELECTORS.phone);
  if (!el) return "";

  const innerText = cleanText(el.querySelector(MAPS_SELECTORS.itemTextNode)?.textContent);
  if (innerText) return innerText;

  const aria = cleanText(el.getAttribute("aria-label"));
  if (aria) {
    return cleanText(aria.replace(/^(Telepon|Phone)\s*:\s*/i, ""));
  }

  const dataId = el.getAttribute("data-item-id");
  if (dataId && /^phone:tel:/i.test(dataId)) {
    return cleanText(dataId.replace(/^phone:tel:/i, ""));
  }

  const href = el.getAttribute("href");
  if (href && /^tel:/i.test(href)) {
    return cleanText(href.replace(/^tel:/i, ""));
  }

  return cleanText(el.textContent);
}

/**
 * Mengekstrak tautan website bisnis dari panel detail (href utama, fallback ke teks .Io6YTe).
 */
export function extractWebsite(root: ParentNode | null): string {
  if (!root) return "";
  const el = queryFirst(root, MAPS_SELECTORS.website);
  if (!el) return "";

  const href = el.getAttribute("href");
  if (href && href.trim()) {
    return cleanWebsiteUrl(href);
  }

  const innerText = cleanText(el.querySelector(MAPS_SELECTORS.itemTextNode)?.textContent);
  if (innerText) {
    return cleanWebsiteUrl(innerText);
  }

  const aria = cleanText(el.getAttribute("aria-label"));
  if (aria) {
    const stripped = cleanText(aria.replace(/^(Situs\s*Web|Website)\s*:\s*/i, ""));
    if (stripped) return cleanWebsiteUrl(stripped);
  }

  return "";
}
