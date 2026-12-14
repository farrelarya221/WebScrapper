import type { BusinessLead } from "./types";

/**
 * Menormalisasi nomor telepon Indonesia menjadi tautan https://wa.me/628...
 * Aturan:
 * 1. Hapus semua karakter non-digit.
 * 2. Jika diawali "08", ubah awalan "0" menjadi "62".
 * 3. Jika diawali "8" dengan panjang 9 sampai 13 digit, tambahkan awalan "62".
 * 4. Hanya hasilkan tautan jika diawali "628" dan panjang total 11 sampai 15 digit.
 * 5. Nomor telepon rumah (0274, 021, 022, dll) atau tidak valid mengembalikan string kosong.
 */
export function normalizePhoneToWaLink(rawPhone: string | null | undefined): string {
  if (!rawPhone) return "";

  let digits = rawPhone.replace(/\D/g, "");
  if (!digits) return "";

  if (digits.startsWith("08")) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8") && digits.length >= 9 && digits.length <= 13) {
    digits = `62${digits}`;
  }

  if (digits.startsWith("628") && digits.length >= 11 && digits.length <= 15) {
    return `https://wa.me/${digits}`;
  }

  return "";
}

/**
 * Merender template pesan WhatsApp dengan mengganti placeholder {name} dan {category}.
 */
export function renderOutreachMessage(
  template: string,
  lead: Pick<BusinessLead, "name" | "category">,
): string {
  const safeName = lead.name?.trim() || "Bapak/Ibu";
  const safeCategory = lead.category?.trim() || "usaha Anda";

  return template
    .replace(/\{name\}/gi, safeName)
    .replace(/\{category\}/gi, safeCategory)
    .trim();
}

/**
 * Membangun tautan WhatsApp lengkap dengan query parameter ?text=<encoded_template>.
 * Mengembalikan string kosong jika waLink tidak tersedia.
 */
export function buildWhatsAppOutreachUrl(
  waLink: string,
  template: string,
  lead: Pick<BusinessLead, "name" | "category">,
): string {
  if (!waLink || !waLink.trim()) return "";

  const message = renderOutreachMessage(template, lead);
  if (!message) return waLink;

  const separator = waLink.includes("?") ? "&" : "?";
  return `${waLink}${separator}text=${encodeURIComponent(message)}`;
}
