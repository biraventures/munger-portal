"use client";

import { useEffect, useState } from "react";
import { Clock, FileText, Loader2 } from "lucide-react";
import { ADMIN_ROLE_LABELS } from "@/lib/admin-auth";
import {
  fetchAdminShopAgreementBlobUrl,
  fetchAdminShopAgreementDocument,
  type AdminShopAgreementDocumentMeta,
  type AdminShopAgreementPendingRequest,
} from "@/lib/admin-shop-api";
import { PdfViewerDialog } from "@/components/pdf-viewer-dialog";

/** A shop's signed agreement PDF for officers: the approved copy, and one still in review (view only). */
export function ShopAgreementDocumentView({ shopNo }: { shopNo: string }) {
  const [data, setData] = useState<{
    document: AdminShopAgreementDocumentMeta | null;
    pending: AdminShopAgreementPendingRequest | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<"approved" | "pending" | null>(null);
  const [viewer, setViewer] = useState<{ url: string; title: string } | null>(null);

  useEffect(() => {
    fetchAdminShopAgreementDocument(shopNo)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not check the agreement document."));
  }, [shopNo]);

  async function open(which: "approved" | "pending") {
    setError(null);
    setOpening(which);
    try {
      const url = await fetchAdminShopAgreementBlobUrl(shopNo, which === "pending");
      setViewer({ url, title: (which === "pending" ? data?.pending?.file_name : data?.document?.file_name) || "Agreement document" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open the document.");
    } finally {
      setOpening(null);
    }
  }

  return (
    <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="mb-3 text-sm font-semibold text-slate-700">Agreement Document (signed PDF)</h2>
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      {!data ? (
        !error && (
          <p className="flex items-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking…
          </p>
        )
      ) : (
        <div className="space-y-3 text-sm">
          {data.document ? (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => open("approved")}
                disabled={opening !== null}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <FileText className="h-3.5 w-3.5" /> {opening === "approved" ? "Opening…" : `View ${data.document.file_name}`}
              </button>
              <span className="text-xs text-slate-500">
                Approved copy, uploaded by {data.document.uploaded_by} on {new Date(data.document.uploaded_at).toLocaleDateString("en-IN")}
              </span>
            </div>
          ) : (
            !data.pending && <p className="text-slate-400">No agreement document has been uploaded for this shop.</p>
          )}
          {data.pending && data.pending.status === "pending" && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <Clock className="h-4 w-4 shrink-0" />
              <span className="flex-1">
                &quot;{data.pending.file_name}&quot; is awaiting approval - with{" "}
                {ADMIN_ROLE_LABELS[data.pending.current_stage] ?? data.pending.current_stage}.
              </span>
              <button
                type="button"
                onClick={() => open("pending")}
                disabled={opening !== null}
                className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium hover:bg-amber-100 disabled:opacity-60"
              >
                {opening === "pending" ? "Opening…" : "View uploaded file"}
              </button>
            </div>
          )}
        </div>
      )}
      {viewer && (
        <PdfViewerDialog
          url={viewer.url}
          title={viewer.title}
          onClose={() => {
            URL.revokeObjectURL(viewer.url);
            setViewer(null);
          }}
        />
      )}
    </section>
  );
}
