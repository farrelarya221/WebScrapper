import { RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { renderOutreachMessage } from "../../utils/phone";
import { DEFAULT_OUTREACH_TEMPLATE, type BusinessLead } from "../../utils/types";

interface OutreachModalProps {
  isOpen: boolean;
  template: string;
  sampleLead?: BusinessLead;
  onSave: (nextTemplate: string) => void;
  onClose: () => void;
}

export function OutreachModal({
  isOpen,
  template,
  sampleLead,
  onSave,
  onClose,
}: OutreachModalProps) {
  const [draft, setDraft] = useState(template);

  useEffect(() => {
    if (isOpen) {
      setDraft(template);
    }
  }, [isOpen, template]);

  if (!isOpen) return null;

  const previewTarget = sampleLead ?? {
    name: "Klinik Gigi Sehat",
    category: "Klinik Gigi",
  };
  const previewText = renderOutreachMessage(draft, previewTarget);

  const insertPlaceholder = (token: "{name}" | "{category}") => {
    setDraft((prev) => `${prev}${prev.endsWith(" ") || prev.length === 0 ? "" : " "}${token}`);
  };

  const handleSave = () => {
    const cleaned = draft.trim() || DEFAULT_OUTREACH_TEMPLATE;
    onSave(cleaned);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="outreach-modal-title"
    >
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
          <h2
            id="outreach-modal-title"
            className="text-xs font-semibold text-slate-900"
          >
            Template Pesan WhatsApp
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="outreach-textarea"
                className="text-[11px] font-medium text-slate-600"
              >
                Isi Pesan
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => insertPlaceholder("{name}")}
                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-mono text-slate-700 hover:bg-slate-100"
                >
                  +&#123;name&#125;
                </button>
                <button
                  type="button"
                  onClick={() => insertPlaceholder("{category}")}
                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-mono text-slate-700 hover:bg-slate-100"
                >
                  +&#123;category&#125;
                </button>
              </div>
            </div>

            <textarea
              id="outreach-textarea"
              rows={4}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-slate-50 p-2 text-xs leading-relaxed text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
              placeholder="Tulis pesan penawaran WhatsApp..."
            />
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Pratinjau Pesan
            </div>
            <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-700">
              {previewText || "Pesan kosong"}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setDraft(DEFAULT_OUTREACH_TEMPLATE)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Default</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Simpan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
