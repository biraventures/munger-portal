"use client";

import { useEffect } from "react";
import { Download, ExternalLink, X } from "lucide-react";

/**
 * Shows a PDF (an object URL fetched with the login's token) inside the page. Opening a new tab after the file has
 * downloaded is blocked by browsers' pop-up blockers, so the file is shown here, with links (real clicks) to open it
 * in a new tab or download it.
 */
export function PdfViewerDialog({ url, title, onClose }: { url: string; title: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[100] flex flex-col bg-black/70 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-lg bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-2.5">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{title}</p>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5" /> Open in new tab
          </a>
          <a
            href={url}
            download={title.toLowerCase().endsWith(".pdf") ? title : `${title}.pdf`}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Download
          </a>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <iframe src={url} title={title} className="h-full w-full flex-1 border-0" />
      </div>
    </div>
  );
}
