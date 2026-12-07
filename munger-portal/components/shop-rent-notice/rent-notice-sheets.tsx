"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import type { PrintableShopDemand } from "@/lib/shop-api";
import type { FollowupNotice } from "@/lib/shop-rent-notice-api";
import { DocumentVerificationQR } from "@/components/operator/document-verification-qr";

function money(v: string | number | null | undefined): string {
  return Number(v ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export type RentNoticeItem = { kind: "demand"; demand: PrintableShopDemand } | { kind: "followup"; followup: FollowupNotice };

const FOLLOWUP_TITLE: Record<FollowupNotice["outcome"], string> = {
  refused: "NOTICE - REFUSAL TO ACCEPT THE RENT NOTICE / PAY THE RENT",
  disputed: "NOTICE - DISPUTE OF THE RENT DEMANDED",
  shop_closed: "NOTICE - SHOP FOUND CLOSED AT THE TIME OF SERVICE",
  other_person: "NOTICE - SHOP FOUND OCCUPIED BY A PERSON OTHER THAN THE ALLOTTEE",
};

function followupBody(f: FollowupNotice) {
  const d = f.demand;
  const ref = `Rent Demand Notice No. ${d.formattedDemandNo} dated ${d.demandDate} for ₹${money(d.totalAmountDemanded)} (rent from ${d.periodStartMonth} to ${d.periodEndMonth})`;
  switch (f.outcome) {
    case "refused":
      return (
        <>
          <p>
            The {ref} was taken for service on you on {f.servedOn}. You refused to accept the notice and / or to pay the rent due. The
            notice is treated as duly served on you.
          </p>
          <p className="mt-1.5">
            You are hereby directed to pay the full amount at the Nagar Nigam counter within <b>7 days</b> of this notice. If it is not
            paid, action will be taken as per the terms and conditions of your allotment agreement, including cancellation of the allotment
            and recovery of the dues.
          </p>
        </>
      );
    case "disputed":
      return (
        <>
          <p>
            When the {ref} was served on you on {f.servedOn}, you disputed the amount
            {f.notes ? (
              <>
                {" "}
                (<i>{f.notes}</i>)
              </>
            ) : null}
            .
          </p>
          <p className="mt-1.5">
            You are hereby directed to appear before the Stall Prabhari, Nagar Nigam Munger within <b>7 days</b> of this notice with your
            allotment agreement, rent receipts and any other document in support of your claim. If you do not appear, the amount demanded
            will be treated as accepted by you and will be recovered as per the terms of your allotment agreement.
          </p>
        </>
      );
    case "shop_closed":
      return (
        <>
          <p>
            The {ref} was taken for service on {f.servedOn}, but the shop was found closed and the notice could not be handed over. This
            notice is being affixed at the shop / sent to your address on record.
          </p>
          <p className="mt-1.5">
            You are hereby directed to pay the full amount at the Nagar Nigam counter within <b>7 days</b> of this notice. Keeping an
            allotted shop closed for long periods, or not paying the rent, may lead to action as per the terms and conditions of your
            allotment agreement, including cancellation of the allotment.
          </p>
        </>
      );
    case "other_person":
      return (
        <>
          <p>
            When the {ref} was taken for service on {f.servedOn}, the shop was found occupied by a person other than you, the allottee
            {f.otherPersonName ? (
              <>
                {" "}
                (<b>{f.otherPersonName}</b>)
              </>
            ) : null}
            . Sub-letting, transferring or handing over an allotted shop without the written permission of the Nagar Nigam is a breach of
            the terms of allotment.
          </p>
          <p className="mt-1.5">
            You are hereby directed to show cause in writing before the Stall Prabhari, Nagar Nigam Munger within <b>7 days</b> of this
            notice why your allotment should not be cancelled, and to pay the rent due in full. If no satisfactory reply is received, action
            will be taken as per the terms of allotment without further notice.
          </p>
        </>
      );
  }
}

function Half({ item, copy }: { item: RentNoticeItem; copy: "shop" | "receiving" }) {
  const d = item.kind === "demand" ? item.demand : item.followup.demand;
  const no = item.kind === "demand" ? d.formattedDemandNo : item.followup.noticeNo;
  const date = item.kind === "demand" ? d.demandDate : item.followup.issuedOn;
  return (
    <div
      className="flex h-[147mm] flex-col overflow-hidden px-[9mm] py-[7mm] text-[10.5px] leading-snug text-black"
      style={{ fontFamily: "Arial, sans-serif" }}
    >
      <div className="flex items-start justify-between gap-2 border-b-2 border-black pb-1">
        {item.kind === "demand" ? <DocumentVerificationQR url={d.verificationUrl} /> : <span className="w-[60px]" />}
        <div className="flex-1 text-center">
          <p className="text-[15px] font-bold">नगर निगम, मुंगेर / MUNGER NAGAR NIGAM</p>
          <p className="text-[11px] font-semibold">
            {item.kind === "demand" ? "MUNICIPAL SHOP RENT - DEMAND NOTICE" : FOLLOWUP_TITLE[item.followup.outcome]}
          </p>
        </div>
        <div className="w-[150px] shrink-0 text-right text-[10px]">
          <p className="mb-0.5 rounded bg-black px-1 text-center font-bold text-white">
            {copy === "shop" ? "SHOP'S COPY" : "RECEIVING COPY"}
          </p>
          <p>
            <b>No.</b> {no}
          </p>
          <p>
            <b>Date</b> {date}
          </p>
        </div>
      </div>

      <div className="mt-1.5 grid grid-cols-2 gap-x-4">
        <p>
          <b>To:</b> {d.holderName || "The Allottee"}
          {d.holderMobile ? `, ${d.holderMobile}` : ""}
        </p>
        <p>
          <b>Shop No:</b> {d.shopNo} · <b>Market:</b> {d.marketName ?? "-"}
        </p>
        <p className="col-span-2">
          <b>Location / Address:</b> {d.location}
          {d.holderAddress ? ` · ${d.holderAddress}` : ""}
        </p>
      </div>

      {item.kind === "demand" ? (
        <>
          <table className="mt-1.5 w-full border-collapse text-[10px]">
            <tbody>
              <tr>
                <td className="border border-black px-1 py-0.5">
                  Rent due ({d.periodStartMonth} to {d.periodEndMonth})
                </td>
                <td className="w-[90px] border border-black px-1 py-0.5 text-right">{money(d.baseRentAmount)}</td>
              </tr>
              {Number(d.penaltyAmount) > 0 && (
                <tr>
                  <td className="border border-black px-1 py-0.5">Late fee / penalty</td>
                  <td className="border border-black px-1 py-0.5 text-right">{money(d.penaltyAmount)}</td>
                </tr>
              )}
              {Number(d.miscCostAmount) > 0 && (
                <tr>
                  <td className="border border-black px-1 py-0.5">Misc cost{d.miscCostReason ? ` (${d.miscCostReason})` : ""}</td>
                  <td className="border border-black px-1 py-0.5 text-right">{money(d.miscCostAmount)}</td>
                </tr>
              )}
              {Number(d.miscRebateAmount) > 0 && (
                <tr>
                  <td className="border border-black px-1 py-0.5">Rebate{d.miscRebateReason ? ` (${d.miscRebateReason})` : ""}</td>
                  <td className="border border-black px-1 py-0.5 text-right">-{money(d.miscRebateAmount)}</td>
                </tr>
              )}
              <tr className="font-bold">
                <td className="border border-black px-1 py-0.5">Total amount due</td>
                <td className="border border-black px-1 py-0.5 text-right">₹ {money(d.totalAmountDemanded)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-1.5">
            You are hereby notified that ₹{money(d.totalAmountDemanded)} is outstanding as rent of the above shop allotted to you by Nagar
            Nigam Munger. Please pay it at the Nagar Nigam counter within <b>15 days</b> and collect the receipt. This notice is not a
            payment receipt.
          </p>
        </>
      ) : (
        <div className="mt-1.5">{followupBody(item.followup)}</div>
      )}

      <div className="mt-auto">
        {copy === "shop" ? (
          <div className="flex items-end justify-between pt-2">
            <p className="text-[9px] text-slate-600">
              {item.kind === "demand" ? `Generated by ${d.generatedBy}.` : `Issued by ${item.followup.issuedBy}.`} Computer generated.
            </p>
            <p className="text-center">
              ____________________
              <br />
              Stall Prabhari, Nagar Nigam Munger
            </p>
          </div>
        ) : (
          <div className="rounded border border-black p-1.5">
            <p className="mb-1 font-semibold">Acknowledgement - received the above notice</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              <p>Name: ______________________________</p>
              <p>Signature: __________________________</p>
              <p>Mobile: _____________________________</p>
              <p>Date: _______________________________</p>
              <p className="col-span-2">Served by (Stall Prabhari): ______________________ Date of service: ______________</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Shop rent notices / follow-up notices to print: one A4 sheet each, the shop's copy above and the receiving copy below
 * (cut along the dotted line; the signed receiving copy is uploaded afterwards).
 */
export function RentNoticeSheets({ items, onClose }: { items: RentNoticeItem[]; onClose: () => void }) {
  useEffect(() => {
    document.body.classList.add("printing-rent-notices");
    return () => document.body.classList.remove("printing-rent-notices");
  }, []);

  return createPortal(
    <div className="rent-notice-root fixed inset-0 z-50 overflow-auto bg-slate-700/80 py-4 print:static print:overflow-visible print:bg-white print:py-0">
      <div className="no-print mx-auto mb-3 flex w-[210mm] max-w-full items-center justify-between gap-2 rounded-md bg-white px-4 py-2">
        <p className="text-sm text-slate-600">
          {items.length} notice{items.length === 1 ? "" : "s"} - one A4 sheet each (shop&apos;s copy + receiving copy).
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-nnm-blue px-3 py-1.5 text-sm font-semibold text-white"
          >
            <Printer className="h-4 w-4" /> Print
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700"
          >
            <X className="h-4 w-4" /> Close
          </button>
        </div>
      </div>
      {items.map((item, i) => (
        <div key={i} className="rent-notice-sheet mx-auto mb-4 w-[210mm] bg-white print:mb-0">
          <Half item={item} copy="shop" />
          <div className="border-t border-dashed border-black text-center text-[8px] leading-none text-slate-500">✂ cut here</div>
          <Half item={item} copy="receiving" />
        </div>
      ))}
    </div>,
    document.body,
  );
}
