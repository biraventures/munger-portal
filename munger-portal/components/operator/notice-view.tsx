"use client";

import { HindiTaxTerms } from "./hindi-tax-terms";
import { useRef } from "react";
import { Printer } from "lucide-react";
import type { DemandNoticeData, DemandNoticeReprintData } from "@/lib/demand-notice-api";
import { DocumentVerificationQR } from "./document-verification-qr";
import { printElementInNewWindow } from "@/lib/print-in-new-window";
import { totalArv, vacantArv } from "@/lib/vacant-arv";
import { CancelledWatermark, CancelledBanner, SupersededBanner } from "./cancelled-document-notice";

function str(v: unknown): string {
  return v === null || v === undefined ? "" : String(v);
}

/**
 * Renders a demand notice - used both right after generation (a
 * freshly-created DemandNoticeData, never settled/cancelled/
 * superseded yet) and for a reprint (a DemandNoticeReprintData, which
 * adds the notice's current lifecycle status). Same component either
 * way, so a reprint is word-for-word, line-for-line identical to the
 * notice as originally issued - the only addition for a reprint is
 * the lifecycle-status block at the very end (settled/cancelled/
 * superseded), which wasn't and couldn't have been on the original
 * printout since that status didn't exist yet at generation time.
 */
export function NoticeView({
  notice,
  onClose,
  closeLabel = "Back to property",
}: {
  notice: DemandNoticeData | DemandNoticeReprintData;
  onClose: () => void;
  closeLabel?: string;
}) {
  const printRef = useRef<HTMLDivElement>(null);
  const p = notice.property;
  const calc = notice.taxCalc;
  const t = notice.totals;
  const arrearsLabel = t.arrearsPeriod
    ? t.arrearsPeriod.fromYear === t.arrearsPeriod.toYear
      ? t.arrearsPeriod.fromYear
      : `${t.arrearsPeriod.fromYear} to ${t.arrearsPeriod.toYear}`
    : "";
  // Present only on a reprint (see DemandNoticeReprintData) - absent on
  // a freshly-generated notice, which by definition is none of these yet.
  const status = "cancelled" in notice ? notice : null;
  // Normally solid waste is the only charge on the notice (line D). The other charges are shown only when a holding
  // actually carries one - they are part of the total, so hiding a non-zero one would make the total not add up.
  const extraCharges = [p.penal_charge, p.water_charge, p.boring_charge, p.form_fee, p.misc_cost].some((v) => Number(v) > 0);

  return (
    <div>
      <div className="no-print mb-4 flex items-center justify-between">
        <button
          onClick={() => printRef.current && printElementInNewWindow(printRef.current)}
          className="inline-flex items-center gap-2 rounded-md bg-nnm-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-nnm-blue-dark"
        >
          <Printer className="h-4 w-4" />
          Print / Save as PDF
        </button>
        <button onClick={onClose} className="text-sm font-medium text-nnm-blue hover:underline">
          {closeLabel}
        </button>
      </div>

      <div
        ref={printRef}
        className="printable-area rounded-xl border border-slate-200 bg-white p-6 text-[12px] text-[#222]"
        style={{ fontFamily: "Arial, sans-serif", position: "relative" }}
      >
        {status?.cancelled && <CancelledWatermark />}
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b-2 border-nnm-blue pb-1.5">
          <DocumentVerificationQR url={notice.verificationUrl} />
          <div className="flex-1 text-center">
            <h1 className="m-0 text-[15px] font-bold leading-tight text-nnm-blue">MUNGER NAGAR NIGAM</h1>
            <div className="text-[11px] font-bold text-red-700">
              HOLDING TAX — DEMAND NOTICE{notice.reminderLabel ? ` (${notice.reminderLabel.toUpperCase()})` : ""}
            </div>
          </div>
          <div className="w-[170px] shrink-0 text-right text-[10px] leading-snug">
            <div>
              <b className="text-nnm-blue">Demand Notice No -</b> {notice.formattedDemandNo}
            </div>
            <div>
              <b className="text-nnm-blue">Assessment Year -</b> {str(p.assessment_year)}
            </div>
            <div>
              <b className="text-nnm-blue">Notice Date -</b> {notice.date}
            </div>
          </div>
        </div>

        {/* Reprint-only lifecycle status - see the `status` comment above. Not part of the notice as originally issued. */}
        {status?.cancelled && <CancelledBanner reason={status.cancelledReason} />}
        {status && !status.cancelled && status.superseded && <SupersededBanner />}

        {notice.reminderLabel && (
          <div className="mt-1.5 rounded border border-amber-400 bg-amber-50 px-3 py-1 text-[11px] leading-snug text-amber-800">
            <b>This is a {notice.reminderLabel} notice.</b> It supersedes and settles the previous unsettled
            notice(s):{" "}
            {notice.previousUnsettledDemandNos.join(", ")}. Those earlier notices are no longer separately payable —
            only this notice&apos;s amount is due.
          </div>
        )}

        {t.partPayment && (
          <div className="mt-1.5 rounded border border-blue-400 bg-blue-50 px-3 py-1 text-[11px] leading-snug text-blue-900">
            <b>PART PAYMENT NOTICE.</b> This notice covers only {t.partPayment.years} year(s):{" "}
            {t.partPayment.fromYear} to {t.partPayment.toYear}. After payment, tax will be treated as paid till{" "}
            {t.partPayment.toYear}; the remaining years up to the current year will be demanded separately.
          </div>
        )}

        {t.balanceAfterPartPaymentReceipt && (
          <div className="mt-1.5 rounded border border-green-500 bg-green-50 px-3 py-1 text-[11px] leading-snug text-green-900">
            <b>BALANCE DEMAND AFTER PART PAYMENT.</b> Part payment has been received vide Receipt No {t.balanceAfterPartPaymentReceipt}. This
            notice shows the dues that remain pending against this holding.
          </div>
        )}

        {/* Not-a-receipt banner */}
        <div className="mt-1.5 rounded border border-red-700 bg-red-50 px-2 py-1 text-center text-[10.5px] font-bold text-red-700">
          THIS IS NOT THE PAYMENT RECEIPT. KINDLY COLLECT THE PAYMENT RECEIPT WHEN YOU PAY THE TAX.
        </div>

        {/* Info grid */}
        <div className="mt-1.5 flex gap-5 text-[11px]">
          <div className="flex-1 leading-[1.35]">
            <div>
              <b className="inline-block w-[150px]">Owner Name</b> {str(p.owner_name)}
            </div>
            <div>
              <b className="inline-block w-[150px]">{str(p.relation_type)}</b> {str(p.relation_name)}
            </div>
            <div>
              <b className="inline-block w-[150px]">Mobile No</b> {str(p.mobile_no)}
            </div>
            <div>
              <b className="inline-block w-[150px]">Area (Total Plot)</b> {str(p.area_sqft)} sqft
            </div>
            <div>
              <b className="inline-block w-[150px]">Address</b> {str(p.address)}
            </div>
            <div>
              <b className="inline-block w-[150px]">Ward</b> {str(p.ward)}
            </div>
          </div>
          <div className="flex-1 leading-[1.35]">
            <div>
              <b className="inline-block w-[150px]">Holding No</b> {str(p.holding_no)}
            </div>
            <div>
              <b className="inline-block w-[150px]">Road Type</b> {str(p.road_type)}
            </div>
            <div>
              <b className="inline-block w-[150px]">Rain Water Harvesting</b> {p.rain_water_harvesting ? "Yes" : "No"}
            </div>
            <div>
              <b className="inline-block w-[150px]">Old Holding No</b> {str(p.old_holding_no)}
            </div>
            <div>
              <b className="inline-block w-[150px]">Old PID</b> {str(p.old_pid)}
            </div>
            <div>
              <b className="inline-block w-[150px]">Taxable Vacant Area</b> {calc.vacant.taxableArea} sqft{" "}
              <span className="text-[9px] text-slate-400">(= Total Plot Area − Ground Floor Built-up Area × 1.43)</span>
            </div>
          </div>
        </div>

        {/* Floor breakdown */}
        <table className="mt-2 w-full border-collapse text-[11px] leading-tight">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 px-1.5 py-px text-left">Floor</th>
              <th className="border border-slate-400 px-1.5 py-px text-left">Area</th>
              <th className="border border-slate-400 px-1.5 py-px text-left">Const.</th>
              <th className="border border-slate-400 px-1.5 py-px text-left">Usage</th>
              <th className="border border-slate-400 px-1.5 py-px text-left">Occ.</th>
              <th className="border border-slate-400 px-1.5 py-px text-right">Rate</th>
              <th className="border border-slate-400 px-1.5 py-px text-right">ARV</th>
              <th className="border border-slate-400 px-1.5 py-px text-right">Tax @ 9%</th>
            </tr>
          </thead>
          <tbody>
            {Number(calc.vacant.groundFloorBuiltArea) > Number(p.area_sqft) ? (
              // Reverse-solved floor area (from a known ARV, for a partially-known
              // property) came out larger than the plot itself — physically
              // impossible to show as a per-floor breakdown without looking like
              // an error to whoever reads the notice. Same total ARV/Tax either
              // way (unaffected below); just collapsed to one line here.
              <tr>
                <td className="border border-slate-400 px-1.5 py-px" colSpan={2}>
                  <b>Total Built-up Area</b>
                </td>
                <td className="border border-slate-400 px-1.5 py-px" colSpan={6}>
                  {calc.vacant.groundFloorBuiltArea} sqft
                </td>
              </tr>
            ) : (
              calc.breakdown.map((row, i) =>
                row.error ? (
                  <tr key={i}>
                    <td colSpan={8} className="border border-slate-400 px-1.5 py-px text-red-700">
                      {row.floor}: {row.error}
                    </td>
                  </tr>
                ) : row.demolished ? (
                  <tr key={i} className="italic text-slate-400">
                    <td className="border border-slate-400 px-1.5 py-px">{row.floor} (earlier)</td>
                    <td colSpan={4} className="border border-slate-400 px-1.5 py-px">
                      Earlier details (demolished, or use / size changed) - counted only for the years they applied
                    </td>
                    <td className="border border-slate-400 px-1.5 py-px text-right">—</td>
                    <td className="border border-slate-400 px-1.5 py-px text-right">{row.floorArv || "N/A"}</td>
                    <td className="border border-slate-400 px-1.5 py-px text-right">{row.floorTax || "N/A"}</td>
                  </tr>
                ) : (
                  <tr key={i}>
                    <td className="border border-slate-400 px-1.5 py-px">{row.floor}</td>
                    <td className="border border-slate-400 px-1.5 py-px">{row.area}</td>
                    <td className="border border-slate-400 px-1.5 py-px">{row.constType}</td>
                    <td className="border border-slate-400 px-1.5 py-px">{row.usage}</td>
                    <td className="border border-slate-400 px-1.5 py-px">{row.occupancy}</td>
                    <td className="border border-slate-400 px-1.5 py-px text-right">{row.rate}</td>
                    <td className="border border-slate-400 px-1.5 py-px text-right">{row.floorArv}</td>
                    <td className="border border-slate-400 px-1.5 py-px text-right">{row.floorTax}</td>
                  </tr>
                ),
              )
            )}
            <tr className={Number(calc.vacant.tax) <= 0 ? "text-slate-400" : ""}>
              <td className="border border-slate-400 px-1.5 py-px">Vacant Land</td>
              <td className="border border-slate-400 px-1.5 py-px">{calc.vacant.taxableArea}</td>
              <td colSpan={3} className="border border-slate-400 px-1.5 py-px">
                —
              </td>
              <td className="border border-slate-400 px-1.5 py-px text-right">{calc.vacant.rate}</td>
<td className="border border-slate-400 px-1.5 py-px text-right">{vacantArv(calc)}</td>
              <td className="border border-slate-400 px-1.5 py-px text-right">{calc.vacant.tax}</td>
            </tr>
            <tr>
              <td colSpan={6} className="border border-slate-400 px-1.5 py-px">
                <b>Total ARV / Current Year Tax (before rebate)</b>
              </td>
              <td className="border border-slate-400 px-1.5 py-px text-right">
                <b>{totalArv(calc)}</b>
              </td>
              <td className="border border-slate-400 px-1.5 py-px text-right">
                <b>{calc.currentTax}</b>
              </td>
            </tr>
          </tbody>
        </table>

        {t.partPayment && (
          <table className="mt-2 w-full border-collapse text-[11px] leading-tight">
            <thead>
              <tr>
                <th className="border border-slate-400 bg-slate-100 px-1.5 py-px text-left">Particulars</th>
                <th className="border border-slate-400 bg-slate-100 px-1.5 py-px text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-slate-400 px-1.5 py-px">
                  Tax Amount — {t.partPayment.fromYear} to {t.partPayment.toYear} ({t.partPayment.years} year(s))
                </td>
                <td className="border border-slate-400 px-1.5 py-px text-right">{t.arrearsBaseTax}</td>
              </tr>
              <tr>
                <td className="border border-slate-400 px-1.5 py-px">Penalty (late fee on the above years, as on {notice.date})</td>
                <td className="border border-slate-400 px-1.5 py-px text-right">{t.penalty}</td>
              </tr>
              <tr>
                <td className="border border-slate-400 px-1.5 py-px">
                  <b>Total Amount Due (Part Payment)</b>
                </td>
                <td className="border border-slate-400 px-1.5 py-px text-right">
                  <b>{t.grandTotal}</b>
                </td>
              </tr>
            </tbody>
          </table>
        )}

        {/* Totals table */}
        {!t.partPayment && (
        <table className="mt-2 w-full border-collapse text-[11px] leading-tight">
          <thead>
            <tr>
              <th className="border border-slate-400 bg-slate-100 px-1.5 py-px text-left" colSpan={5}>
                Particulars
              </th>
              <th className="border border-slate-400 bg-slate-100 px-1.5 py-px text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                <b>A. Tax Amount — Current Year{t.currentYear ? ` (${t.currentYear.year})` : ""}</b>
              </td>
              <td className="border-x border-slate-400 px-1.5 py-px text-right">
                <b>{t.currentTaxBase}</b>
              </td>
            </tr>
            <tr>
              <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px pl-6 italic text-black">
                — of which, Vacant Land Tax (Taxable Vacant Area: {calc.vacant.taxableArea} sqft @ ₹{calc.vacant.rate}/sqft)
              </td>
              <td className="border-x border-slate-400 px-1.5 py-px text-right italic text-black">{calc.vacant.tax}</td>
            </tr>
            {Number(t.currentTaxAreaRebate) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px pl-6 italic text-black">
                  {String(t.currentTaxAreaRebateReason ?? "").startsWith("Exempt from holding tax") ? (
                    <>— {t.currentTaxAreaRebateReason} — the whole year&apos;s holding tax is waived; solid waste user charge still applies</>
                  ) : (
                    <>
                      — Plinth Area / Rain Water Harvesting Rebate already applied
                      {t.currentTaxAreaRebateReason ? ` (${t.currentTaxAreaRebateReason})` : ""} — this is why A is less than
                      the floorwise total above
                    </>
                  )}
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right italic text-black">
                  −{t.currentTaxAreaRebate}
                </td>
              </tr>
            )}
            {Number(t.yearWiseArrears) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                  <b>B. Tax Amount — Previous Years{arrearsLabel ? ` (${arrearsLabel})` : ""} (Outstanding Demand, before penalty)</b>
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right">
                  <b>{t.arrearsBaseTax}</b>
                </td>
              </tr>
            )}
            {Number(t.penalty) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px pl-6 text-black">
                  — Penalty (late fee on arrears{arrearsLabel ? ` ${arrearsLabel}` : ""} above, computed per pending year)
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right text-black">{t.penalty}</td>
              </tr>
            )}
            {Number(t.totalFineAmount) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                  <b>C. Total Fine Amount</b> (2%/month up to 31 Mar 2013, 1.5%/month after, since 1 Oct, current year)
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right">
                  <b>{t.totalFineAmount}</b>
                </td>
              </tr>
            )}
            {Number(t.currentTaxRebate) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                  − Early-Payment Rebate on Current Year Tax
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right">{t.currentTaxRebate}</td>
              </tr>
            )}
            <tr>
              <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                {extraCharges ? "Solid Waste User Charge" : <b>D. Solid Waste User Charge</b>}
                {t.solidWaste && (
                  <span className="text-[10px] text-slate-600">
                    {" "}
                    — {t.solidWaste.years === 1 ? t.solidWaste.toYear : `${t.solidWaste.fromYear} to ${t.solidWaste.toYear}`} ({t.solidWaste.years}{" "}
                    {t.solidWaste.years === 1 ? "year" : "years"} × ₹{t.solidWaste.annual})
                  </span>
                )}
              </td>
              <td className="border-x border-slate-400 px-1.5 py-px text-right">{extraCharges ? str(p.solid_waste_charge) : <b>{str(p.solid_waste_charge)}</b>}</td>
            </tr>
            {t.solidWasteNotIncluded && (
              <tr>
                <td colSpan={6} className="border-x border-slate-400 px-1.5 py-px text-[10px] italic text-slate-700">
                  Solid waste user charge of ₹{t.solidWasteNotIncluded.amount} for{" "}
                  {t.solidWasteNotIncluded.years === 1 ? t.solidWasteNotIncluded.toYear : `${t.solidWasteNotIncluded.fromYear} to ${t.solidWasteNotIncluded.toYear}`}{" "}
                  not included at the owner&apos;s choice - it remains due as arrears and will be charged with the next user charge payment.
                </td>
              </tr>
            )}
            {Number(p.penal_charge) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                  Penal Charge
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right">{str(p.penal_charge)}</td>
              </tr>
            )}
            {Number(p.water_charge) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                  Water Charge
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right">{str(p.water_charge)}</td>
              </tr>
            )}
            {Number(p.boring_charge) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                  Boring Charge
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right">{str(p.boring_charge)}</td>
              </tr>
            )}
            {Number(p.form_fee) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                  Form Fee
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right">{str(p.form_fee)}</td>
              </tr>
            )}
            {Number(p.misc_cost) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                  Miscellaneous Cost ({str(p.misc_cost_reason)})
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right">{str(p.misc_cost)}</td>
              </tr>
            )}
            {extraCharges && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                  <b>D. Solid Waste + Other Charges (subtotal)</b>
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right">
                  <b>{t.otherCharges}</b>
                </td>
              </tr>
            )}
            {Number(p.misc_rebate) > 0 && (
              <tr>
                <td colSpan={5} className="border-x border-slate-400 px-1.5 py-px">
                  − Miscellaneous Rebate ({str(p.misc_rebate_reason)})
                </td>
                <td className="border-x border-slate-400 px-1.5 py-px text-right">{str(p.misc_rebate)}</td>
              </tr>
            )}
            <tr>
              <td colSpan={5} className="border-x border-b border-slate-400 px-1.5 py-px">
                <b>Total Amount Due (A + B + Penalty + C + D, less any rebate above)</b>
              </td>
              <td className="border-x border-b border-slate-400 px-1.5 py-px text-right">
                <b>{t.grandTotal}</b>
              </td>
            </tr>
          </tbody>
        </table>
        )}

        {/* Demand line */}
        <div className="mt-2 rounded border border-amber-400 bg-amber-50 px-3 py-1 text-[11px] leading-snug">
          You are hereby notified that an amount of <b>Rs. {t.grandTotal}</b> is outstanding against Holding No{" "}
          <b>{str(p.holding_no)}</b>
          {t.partPayment ? ` as part payment for ${t.partPayment.fromYear} to ${t.partPayment.toYear}` : ""}. Please clear the dues at the
          earliest at the Nagar Nigam counter to avoid penal charges.
        </div>

        <HindiTaxTerms />

        <div className="mt-2 border-t border-slate-300 pt-1 text-[9.5px] leading-snug text-slate-500">
          This is a computer generated demand notice. This notice is not a payment receipt.
          <br />
          This demand notice is generated based on the measurements provided by holding owner or captured during
          survey in the presence of holding owner, usage category, occupancy type and construction type as also the
          road type. If holding owner has any concerns they can file a written objection in Nagar Nigam Munger. If no
          objection is filed in due time, this demand notice will be considered valid.
          <br />
          <b>
            By agreeing to pay against this demand notice you are agreeing to all the measurements and holding parameters as
            reflected in the demand notice.
          </b>
          <br />
          Generated by {notice.generatedBy} on {notice.date}
        </div>

        {/* Reprint-only lifecycle status - see the `status` comment above. Not part of the notice as originally issued. */}
        {status && (
          <div className="mt-2 text-[9.5px] font-semibold">
            {status.settled ? (
              <span className="text-green-700">This demand has been settled — Receipt No {status.settledReceiptNo}.</span>
            ) : status.superseded ? (
              <span className="text-slate-500">This demand was superseded by a later reminder notice and is no longer separately payable.</span>
            ) : status.cancelled ? null : (
              <span className="text-amber-700">This demand has not yet been settled.</span>
            )}
          </div>
        )}

        {/* Tear-off receiving slip: one copy is printed; the holder keeps the notice and the slip comes back signed. */}
        <div className="mt-3 border-t-2 border-dashed border-slate-500 pt-1 text-[10px] leading-tight" style={{ breakInside: "avoid", pageBreakInside: "avoid" }}>
          <p className="mb-1">
            <span className="text-slate-600">✂ यहाँ से काटें / Cut here</span> &nbsp;
            <b className="text-[11px] text-nnm-blue">RECEIVING SLIP / प्राप्ति पर्ची — Munger Nagar Nigam, Holding Tax Demand Notice</b>
          </p>
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className="whitespace-nowrap border border-slate-400 px-1.5 py-0.5">
                  Demand No: <b>{notice.formattedDemandNo}</b>
                </td>
                <td className="whitespace-nowrap border border-slate-400 px-1.5 py-0.5">
                  Holding No: <b>{str(p.holding_no)}</b>
                </td>
                <td className="whitespace-nowrap border border-slate-400 px-1.5 py-0.5">
                  Date: <b>{notice.date}</b>
                </td>
                <td className="whitespace-nowrap border border-slate-400 px-1.5 py-0.5">
                  Total: <b>Rs. {t.grandTotal}</b>
                </td>
                <td className="border border-slate-400 px-1.5 py-0.5">
                  Owner: <b>{str(p.owner_name)}</b>
                </td>
              </tr>
            </tbody>
          </table>
          <p className="mt-1 leading-[1.8]">
            मैंने यह मांग सूचना दिनांक ____________ को प्राप्त की। / I received this demand notice on ____________.
            <br />
            प्राप्तकर्ता का नाम / Name: ______________________ &nbsp; मोबाइल / Mobile: ______________ &nbsp; हस्ताक्षर / Signature: ______________________
          </p>
        </div>
      </div>
    </div>
  );
}