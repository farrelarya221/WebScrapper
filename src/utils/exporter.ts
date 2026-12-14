import type { BusinessLead } from "./types";

const CSV_HEADERS = [
  "name",
  "category",
  "rating",
  "reviewCount",
  "phone",
  "waLink",
  "address",
  "website",
  "websiteStatus",
  "mapsUrl",
] as const;

/**
 * Meng-escape satu sel CSV sesuai standar RFC 4180 agar rapi di Excel & Google Sheets.
 * Menjamin tidak pernah mengeluarkan "NaN" atau "undefined".
 */
function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" && !Number.isFinite(value)) return "";

  const str = String(value).replace(/\r\n|\r|\n/g, " ");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Mengubah array BusinessLead menjadi string CSV dengan UTF-8 BOM (\uFEFF)
 * agar karakter UTF-8 dan kolom terbuka rapi di Microsoft Excel & Google Sheets.
 */
export function leadsToCsv(leads: BusinessLead[]): string {
  const headerLine = CSV_HEADERS.join(",");

  const rows = leads.map((lead) => {
    const safeRating =
      typeof lead.rating === "number" && Number.isFinite(lead.rating)
        ? lead.rating
        : "";
    const safeReviewCount =
      typeof lead.reviewCount === "number" && Number.isFinite(lead.reviewCount)
        ? Math.max(0, Math.round(lead.reviewCount))
        : 0;

    const cells: Array<string | number> = [
      lead.name ?? "",
      lead.category ?? "",
      safeRating,
      safeReviewCount,
      lead.phone ?? "",
      lead.waLink ?? "",
      lead.address ?? "",
      lead.website ?? "",
      lead.websiteStatus ?? "no_website",
      lead.mapsUrl ?? "",
    ];

    return cells.map(escapeCsvCell).join(",");
  });

  return `\uFEFF${[headerLine, ...rows].join("\r\n")}`;
}

/**
 * Mengubah array BusinessLead menjadi string JSON terformat rapi.
 */
export function leadsToJson(leads: BusinessLead[]): string {
  return JSON.stringify(leads, null, 2);
}

function buildTimestampSuffix(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}`;
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // Tunda pencabutan object URL agar Chrome selesai memulai unduhan
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Mengunduh prospek sebagai file CSV (UTF-8 BOM).
 */
export function exportLeadsToCsv(leads: BusinessLead[]): string {
  const filename = `mapslead-prospek-${buildTimestampSuffix()}.csv`;
  const csvContent = leadsToCsv(leads);
  triggerDownload(csvContent, filename, "text/csv;charset=utf-8;");
  return filename;
}

/**
 * Mengunduh prospek sebagai file JSON.
 */
export function exportLeadsToJson(leads: BusinessLead[]): string {
  const filename = `mapslead-prospek-${buildTimestampSuffix()}.json`;
  const jsonContent = leadsToJson(leads);
  triggerDownload(jsonContent, filename, "application/json;charset=utf-8;");
  return filename;
}
