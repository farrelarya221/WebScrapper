import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  MapPin,
  MessageCircle,
  Phone,
  Star,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { extractNormalizedHostname } from "../../utils/classifier";
import {
  buildWhatsAppOutreachUrl,
  renderOutreachMessage,
} from "../../utils/phone";
import type { BusinessLead } from "../../utils/types";

interface LeadListProps {
  leads: BusinessLead[];
  totalStoredCount: number;
  outreachTemplate: string;
  onDeleteLead: (id: string) => void;
}

export function LeadList({
  leads,
  totalStoredCount,
  outreachTemplate,
  onDeleteLead,
}: LeadListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (lead: BusinessLead) => {
    const message = renderOutreachMessage(outreachTemplate, lead);
    const lines = [
      `${lead.name}${lead.category ? ` (${lead.category})` : ""}`,
      lead.phone ? `Telp: ${lead.phone}` : null,
      lead.address ? `Alamat: ${lead.address}` : null,
      lead.website ? `Link: ${lead.website}` : "Website: Tidak ada",
      `Maps: ${lead.mapsUrl}`,
      "",
      `Pesan Outreach:`,
      message,
    ].filter((line): line is string => line !== null);

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedId(lead.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === lead.id ? null : current));
      }, 1800);
    } catch {
      // Fallback jika Clipboard API tidak tersedia
      const textarea = document.createElement("textarea");
      textarea.value = lines.join("\n");
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopiedId(lead.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === lead.id ? null : current));
      }, 1800);
    }
  };

  if (totalStoredCount === 0) {
    return (
      <div className="rounded-md border border-dashed border-slate-300 bg-white px-4 py-6 text-center">
        <p className="text-xs font-semibold text-slate-800">
          Belum ada prospek terkumpul
        </p>
        <ol className="mt-2 space-y-1 text-left text-[11px] text-slate-500">
          <li>1. Buka Google Maps &amp; cari niche bisnis (misal: &quot;klinik gigi Yogyakarta&quot;).</li>
          <li>2. Atur konfigurasi scan bila perlu, lalu klik <strong>Start Scan</strong>.</li>
          <li>3. Bisnis tanpa website atau hanya memakai sosmed akan muncul otomatis di sini.</li>
        </ol>
      </div>
    );
  }

  if (leads.length === 0) {
    return (
      <div className="rounded-md border border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
        Tidak ada prospek yang cocok dengan filter atau kata kunci pencarian saat ini.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {leads.map((lead) => {
        const waOutreachUrl = buildWhatsAppOutreachUrl(
          lead.waLink,
          outreachTemplate,
          lead,
        );
        const isSocialOnly = lead.websiteStatus === "social_only";
        const domainPreview = lead.website
          ? extractNormalizedHostname(lead.website)
          : "";
        const isCopied = copiedId === lead.id;

        return (
          <article
            key={lead.id}
            className="group rounded-md border border-slate-200 bg-white p-2.5 transition-colors hover:border-slate-300"
          >
            {/* Baris atas: Nama + Status Badge + Hapus */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3
                  className="truncate text-xs font-semibold text-slate-900"
                  title={lead.name}
                >
                  {lead.name}
                </h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                  {lead.category && <span className="truncate">{lead.category}</span>}
                  {lead.rating !== null ? (
                    <span className="inline-flex items-center gap-0.5 font-medium text-slate-700">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      <span>{lead.rating.toFixed(1)}</span>
                      <span className="font-normal text-slate-400">
                        ({lead.reviewCount})
                      </span>
                    </span>
                  ) : (
                    <span className="text-slate-400">Belum ada ulasan</span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    isSocialOnly
                      ? "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200"
                      : "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200"
                  }`}
                >
                  {isSocialOnly ? "Social Only" : "No Website"}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteLead(lead.id)}
                  className="rounded p-0.5 text-slate-300 transition-colors hover:bg-slate-100 hover:text-rose-600"
                  title="Hapus dari daftar"
                  aria-label={`Hapus ${lead.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Info Alamat, Telepon, dan Sosmed */}
            <div className="mt-2 space-y-1 text-[11px] text-slate-600">
              {lead.address && (
                <div className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                  <span className="line-clamp-2 leading-snug" title={lead.address}>
                    {lead.address}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <div className="inline-flex items-center gap-1.5">
                  <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                  <span className="font-medium text-slate-700">
                    {lead.phone || "Tidak ada telepon"}
                  </span>
                </div>

                {isSocialOnly && lead.website && (
                  <a
                    href={lead.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex max-w-[160px] items-center gap-1 truncate text-sky-700 hover:underline"
                    title={lead.website}
                  >
                    <Globe className="h-3 w-3 shrink-0" />
                    <span className="truncate">{domainPreview || lead.website}</span>
                  </a>
                )}
              </div>
            </div>

            {/* Tombol Aksi */}
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-100 pt-2">
              {waOutreachUrl ? (
                <a
                  href={waOutreachUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded bg-emerald-600 px-2 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Nomor telepon rumah atau tidak tersedia untuk WhatsApp"
                  className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-1 rounded bg-slate-100 px-2 py-1.5 text-[11px] font-medium text-slate-400"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>WhatsApp</span>
                </button>
              )}

              <a
                href={lead.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <ExternalLink className="h-3 w-3" />
                <span>Maps</span>
              </a>

              <button
                type="button"
                onClick={() => void handleCopy(lead)}
                className={`inline-flex items-center justify-center gap-1 rounded border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  isCopied
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
                title="Salin data prospek & pesan outreach"
              >
                {isCopied ? (
                  <>
                    <Check className="h-3 w-3" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
