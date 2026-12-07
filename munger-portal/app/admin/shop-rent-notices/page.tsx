"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, Loader2, Printer, Send, Upload } from "lucide-react";
import { AdminHeader } from "@/components/admin-header";
import { useAdminGuard } from "@/lib/use-admin-guard";
import { PdfViewerDialog } from "@/components/pdf-viewer-dialog";
import { MarketSummaryTable } from "@/components/shop-rent-notice/market-summary";
import { RentNoticeSheets, type RentNoticeItem } from "@/components/shop-rent-notice/rent-notice-sheets";
import {
  OUTCOME_LABELS,
  fetchFollowupNotice,
  fetchMarketShops,
  fetchNoticesForPrint,
  fetchServiceFileUrl,
  generateRentNotices,
  readFileBase64,
  recordNoticeService,
  uploadFollowupReceiving,
  type MarketShopRow,
  type ServiceOutcome,
} from "@/lib/shop-rent-notice-api";

const VIEW_ROLES = ["stall_prabhari", "city_manager", "deputy_commissioner", "commissioner"];
const money = (n: number | string | null) => (n === null ? "-" : `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);

/**
 * Shop rent notices: the Stall Prabhari picks a market, issues the rent notice for each shop (from the agreement on
 * record), prints them (two copies to an A4 sheet), serves them and records the service - the signed receiving copy, or
 * what went wrong (refused, disputed, shop closed, another person in the shop - with a photo), which generates a
 * follow-up notice to print and serve in turn. The City Manager, DMC and Commissioner see the same, read only.
 */
export default function ShopRentNoticesPage() {
  const admin = useAdminGuard();
  const [market, setMarket] = useState<string | null>(null);
  const [shops, setShops] = useState<MarketShopRow[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [printing, setPrinting] = useState<RentNoticeItem[] | null>(null);
  const [serving, setServing] = useState<MarketShopRow | null>(null);
  const [viewer, setViewer] = useState<{ url: string; title: string; image: boolean } | null>(null);

  const canAct = admin?.role === "stall_prabhari";

  function load(m: string) {
    setShops(null);
    setSelected(new Set());
    fetchMarketShops(m)
      .then(setShops)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the shops."));
  }
  useEffect(() => {
    if (market) load(market);
  }, [market]);

  async function run(fn: () => Promise<string | void>) {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const msg = await fn();
      if (msg) setInfo(msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function generate(shopNos?: string[]) {
    if (!market) return;
    run(async () => {
      const { results } = await generateRentNotices(shopNos?.length ? { shopNos } : { market });
      const made = results.filter((r) => r.created).length;
      const existing = results.filter((r) => r.demandNo && !r.created).length;
      const failed = results.filter((r) => r.error);
      load(market);
      return (
        `${made} new notice${made === 1 ? "" : "s"} issued` +
        (existing ? `, ${existing} shop${existing === 1 ? "" : "s"} already had an open notice` : "") +
        (failed.length ? `. Not issued: ${failed.map((f) => `${f.shopNo} (${f.error})`).join("; ")}` : ".")
      );
    });
  }

  function printSelected() {
    const nos = (shops ?? []).filter((s) => selected.has(s.shop_no) && s.demand_no).map((s) => s.demand_no!);
    if (!nos.length) return setError("Tick the shops whose notices you want to print (shops with a notice issued).");
    run(async () => {
      const notices = await fetchNoticesForPrint(nos);
      setPrinting(notices.map((demand) => ({ kind: "demand", demand })));
    });
  }

  function printFollowup(serviceId: number) {
    run(async () => {
      const followup = await fetchFollowupNotice(serviceId);
      setPrinting([{ kind: "followup", followup }]);
    });
  }

  async function view(serviceId: number, which: "photo" | "followup", title: string) {
    await run(async () => {
      const url = await fetchServiceFileUrl(serviceId, which);
      const type = (await fetch(url).then((r) => r.blob())).type;
      setViewer({ url, title, image: type.startsWith("image/") });
    });
  }

  if (!admin) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;
  if (!VIEW_ROLES.includes(admin.role)) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AdminHeader admin={admin} />
        <main className="mx-auto max-w-2xl px-6 py-10">
          <div role="alert" className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> Shop rent notices are for the Stall Prabhari (City Manager, DMC and Commissioner
            can view).
          </div>
        </main>
      </div>
    );
  }

  const withNotice = (shops ?? []).filter((s) => s.demand_no);
  const allTicked = withNotice.length > 0 && withNotice.every((s) => selected.has(s.shop_no));

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader admin={admin} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <h1 className="mb-1 text-2xl font-semibold text-slate-900">Shop Rent Notices</h1>
        <p className="mb-6 text-sm text-slate-500">
          Pick a market. Issue the rent notice for its shops, print them (shop&apos;s copy + receiving copy on one A4 sheet), serve them,
          then record the service: upload the signed receiving copy, or note what happened - a follow-up notice is generated for it.
        </p>

        <MarketSummaryTable onPick={setMarket} picked={market} />

        {error && (
          <div role="alert" className="mb-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}
        {info && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {info}
          </div>
        )}

        {!market ? (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">Click a market above.</p>
        ) : !shops ? (
          <p className="flex items-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading {market}…
          </p>
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3">
              <h2 className="text-sm font-semibold text-slate-700">
                {market} - {shops.length} shop{shops.length === 1 ? "" : "s"}
              </h2>
              <div className="flex flex-wrap gap-2">
                {canAct && (
                  <button
                    onClick={() => generate(selected.size ? [...selected] : undefined)}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 rounded-md bg-nnm-blue px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    {selected.size ? `Issue notices for ${selected.size} ticked` : "Issue notices for all shops with agreement"}
                  </button>
                )}
                <button
                  onClick={printSelected}
                  disabled={busy || !selected.size}
                  className="inline-flex items-center gap-1.5 rounded-md border border-nnm-blue px-3 py-1.5 text-xs font-semibold text-nnm-blue disabled:opacity-50"
                >
                  <Printer className="h-3.5 w-3.5" /> Print ticked notices
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-left uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label="Tick all shops"
                        checked={allTicked}
                        onChange={() =>
                          setSelected(allTicked ? new Set() : new Set(shops.filter((s) => s.agreement === "active").map((s) => s.shop_no)))
                        }
                      />
                    </th>
                    <th className="px-3 py-2">Shop</th>
                    <th className="px-3 py-2">Allottee</th>
                    <th className="px-3 py-2 text-right">Rent due</th>
                    <th className="px-3 py-2">Rent notice</th>
                    <th className="px-3 py-2">Service</th>
                  </tr>
                </thead>
                <tbody>
                  {shops.map((s) => (
                    <tr key={s.shop_no} className="border-t border-slate-100 align-top">
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Tick ${s.shop_no}`}
                          disabled={s.agreement !== "active"}
                          checked={selected.has(s.shop_no)}
                          onChange={() =>
                            setSelected((prev) => {
                              const n = new Set(prev);
                              if (n.has(s.shop_no)) n.delete(s.shop_no);
                              else n.add(s.shop_no);
                              return n;
                            })
                          }
                        />
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-slate-800">{s.shop_no}</p>
                        <p className="text-slate-500">{s.location}</p>
                      </td>
                      <td className="px-3 py-2">
                        {s.agreement === "active" ? (
                          <>
                            <p>{s.holder_name}</p>
                            <p className="text-slate-500">{s.holder_mobile}</p>
                          </>
                        ) : s.agreement === "in_approval" ? (
                          <span className="text-amber-700">Agreement in approval</span>
                        ) : (
                          <span className="text-red-700">No agreement</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">{s.agreement === "active" ? money(s.rent_due) : "-"}</td>
                      <td className="px-3 py-2">
                        {s.demand_no ? (
                          <>
                            <p className="font-mono">#{s.demand_no}</p>
                            <p className="text-slate-500">
                              {s.demand_date} · {money(s.demand_total)}
                            </p>
                          </>
                        ) : (
                          <span className="text-slate-400">Not issued</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {!s.demand_no ? (
                          <span className="text-slate-400">-</span>
                        ) : !s.service_outcome ? (
                          canAct ? (
                            <button
                              onClick={() => setServing(s)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Upload className="h-3.5 w-3.5" /> Record service
                            </button>
                          ) : (
                            <span className="text-slate-400">Not served yet</span>
                          )
                        ) : (
                          <div className="space-y-1">
                            <p className={s.service_outcome === "served" ? "font-semibold text-green-700" : "font-semibold text-amber-700"}>
                              {OUTCOME_LABELS[s.service_outcome]} ({s.served_on})
                            </p>
                            <div className="flex flex-wrap gap-1">
                              {(s.service_outcome === "served" || s.service_outcome === "other_person") && (
                                <button
                                  onClick={() => view(s.service_id!, "photo", `${s.shop_no} - service`)}
                                  className="text-nnm-blue underline"
                                >
                                  {s.service_outcome === "served" ? "Receiving copy" : "Photo"}
                                </button>
                              )}
                              {s.followup_notice_no && (
                                <>
                                  <button
                                    onClick={() => printFollowup(s.service_id!)}
                                    className="inline-flex items-center gap-0.5 text-nnm-blue underline"
                                  >
                                    <FileText className="h-3 w-3" /> Follow-up {s.followup_notice_no}
                                  </button>
                                  {s.followup_received ? (
                                    <button
                                      onClick={() => view(s.service_id!, "followup", `${s.followup_notice_no} - receiving`)}
                                      className="text-green-700 underline"
                                    >
                                      Follow-up served
                                    </button>
                                  ) : canAct ? (
                                    <FollowupReceivingButton
                                      serviceId={s.service_id!}
                                      onDone={() => market && load(market)}
                                      onError={setError}
                                    />
                                  ) : (
                                    <span className="text-slate-400">Follow-up not served yet</span>
                                  )}
                                </>
                              )}
                              {canAct && s.service_outcome !== "served" && (
                                <button onClick={() => setServing(s)} className="text-slate-600 underline">
                                  Record again
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {serving && (
        <ServiceDialog
          shop={serving}
          onClose={() => setServing(null)}
          onSaved={(msg, followupServiceId) => {
            setServing(null);
            if (market) load(market);
            if (followupServiceId) printFollowup(followupServiceId);
            setInfo(msg); // after printFollowup, which clears the messages when it starts
          }}
        />
      )}
      {printing && <RentNoticeSheets items={printing} onClose={() => setPrinting(null)} />}
      {viewer &&
        (viewer.image ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setViewer(null)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={viewer.url} alt={viewer.title} className="max-h-full max-w-full rounded bg-white" />
          </div>
        ) : (
          <PdfViewerDialog
            url={viewer.url}
            title={viewer.title}
            onClose={() => {
              URL.revokeObjectURL(viewer.url);
              setViewer(null);
            }}
          />
        ))}
    </div>
  );
}

function FollowupReceivingButton({ serviceId, onDone, onError }: { serviceId: number; onDone: () => void; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <label className="inline-flex cursor-pointer items-center gap-0.5 text-nnm-blue underline">
      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />} Upload follow-up receiving
      <input
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          try {
            await uploadFollowupReceiving(serviceId, await readFileBase64(f));
            onDone();
          } catch (err) {
            onError(err instanceof Error ? err.message : "Could not upload.");
          } finally {
            setBusy(false);
          }
        }}
      />
    </label>
  );
}

function ServiceDialog({
  shop,
  onClose,
  onSaved,
}: {
  shop: MarketShopRow;
  onClose: () => void;
  onSaved: (msg: string, followupServiceId: number | null) => void;
}) {
  const [outcome, setOutcome] = useState<ServiceOutcome>("served");
  const [file, setFile] = useState<File | null>(null);
  const [otherName, setOtherName] = useState("");
  const [notes, setNotes] = useState("");
  const [servedOn, setServedOn] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsFile = outcome === "served" || outcome === "other_person";

  async function save() {
    setError(null);
    if (needsFile && !file)
      return setError(outcome === "served" ? "Upload the signed receiving copy." : "Upload a photo of the person in the shop.");
    if (outcome === "disputed" && !notes.trim()) return setError("Write what the allottee disputes.");
    setBusy(true);
    try {
      const r = await recordNoticeService(shop.demand_no!, {
        outcome,
        file: file ? await readFileBase64(file) : null,
        otherPersonName: otherName.trim() || undefined,
        notes: notes.trim() || undefined,
        servedOn,
      });
      onSaved(
        r.followupNoticeNo
          ? `${shop.shop_no}: recorded - follow-up notice ${r.followupNoticeNo} generated; print and serve it.`
          : `${shop.shop_no}: notice served.`,
        r.followupNoticeNo ? r.id : null,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-label="Record service" className="w-full max-w-lg rounded-xl bg-white p-5 text-sm">
        <h3 className="mb-1 text-base font-semibold text-slate-900">Service of rent notice #{shop.demand_no}</h3>
        <p className="mb-3 text-slate-500">
          Shop {shop.shop_no} · {shop.holder_name}
        </p>
        <fieldset className="mb-3 space-y-1.5">
          <legend className="mb-1 font-medium text-slate-700">What happened?</legend>
          {(Object.keys(OUTCOME_LABELS) as ServiceOutcome[]).map((o) => (
            <label key={o} className="flex items-center gap-2">
              <input type="radio" name="outcome" checked={outcome === o} onChange={() => setOutcome(o)} /> {OUTCOME_LABELS[o]}
            </label>
          ))}
        </fieldset>
        <label className="mb-1 block font-medium text-slate-700" htmlFor="sv-date">
          Date of service
        </label>
        <input
          id="sv-date"
          type="date"
          value={servedOn}
          onChange={(e) => setServedOn(e.target.value)}
          className="mb-3 rounded-md border border-slate-300 px-3 py-1.5"
        />
        {outcome === "other_person" && (
          <>
            <label className="mb-1 block font-medium text-slate-700" htmlFor="sv-other">
              Name of the person found (if told)
            </label>
            <input
              id="sv-other"
              value={otherName}
              onChange={(e) => setOtherName(e.target.value)}
              maxLength={255}
              className="mb-3 w-full rounded-md border border-slate-300 px-3 py-1.5"
            />
          </>
        )}
        <label className="mb-1 block font-medium text-slate-700" htmlFor="sv-file">
          {outcome === "served"
            ? "Signed receiving copy (photo or PDF) - required"
            : outcome === "other_person"
              ? "Photo of the person in the shop - required"
              : "Photo (optional)"}
        </label>
        <input
          id="sv-file"
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="mb-3 block text-xs"
        />
        <label className="mb-1 block font-medium text-slate-700" htmlFor="sv-notes">
          {outcome === "disputed" ? "What is disputed - required" : "Remarks (optional)"}
        </label>
        <textarea
          id="sv-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          maxLength={1000}
          className="mb-3 w-full rounded-md border border-slate-300 px-3 py-1.5"
        />
        {outcome !== "served" && (
          <p className="mb-3 text-xs text-amber-700">A follow-up notice will be generated for this - print it and serve it.</p>
        )}
        {error && <p className="mb-3 rounded-md border border-red-200 bg-red-50 p-2 text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-2 text-slate-700">
            Cancel
          </button>
          <button
            onClick={save}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-md bg-nnm-blue px-4 py-2 font-semibold text-white disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
          </button>
        </div>
      </div>
    </div>
  );
}
