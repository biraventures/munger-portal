"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { LicenseCertificate, type LicenseCertificateData } from "@/components/trade-license/license-certificate";
import type { TradeLicenseApplicationDetail } from "@/lib/trade-license-api";

/** The API sends dates as timestamps (midnight IST = 18:30 UTC the day before): take the IST calendar date. */
function istDate(v: string | null): string | null {
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  return new Date(v).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function toCertificate(a: TradeLicenseApplicationDetail["application"]): LicenseCertificateData {
  return {
    licenseNumber: a.license_number ?? null,
    applicationNumber: a.application_number,
    applicationType: a.application_type === "renewal" ? "renewal" : "new",
    turnoverBracket: a.annual_turnover_bracket,
    applicantName: a.applicant_name,
    relationType: a.relation_type,
    relationName: a.relation_name,
    entityName: a.entity_name,
    entityNameHindi: a.entity_name_hindi,
    entityType: a.entity_type,
    businessCategory: a.business_category,
    typeOfBusiness: a.type_of_business,
    address: a.complete_address,
    holdingNo: a.holding_no,
    areaSqft: a.commercial_area_sqft,
    areaOwnership: a.area_ownership,
    houseownerName: a.houseowner_name,
    nnmShopNo: a.is_nnm_shop ? a.nnm_shop_no : null,
    mobile: a.mobile,
    panNumber: a.firm_pan_number || a.pan_number,
    gstNumber: a.tan_or_gstr_number,
    issuedOn: istDate(a.license_issued_on),
    validTill: istDate(a.license_valid_till),
    durationYears: a.duration_years,
  };
}

/**
 * "Print Licence" for an issued trade licence (approved, with its licence number): opens the A4 licence on screen with
 * Print / Close. Used in the Stall Prabhari (Trade Licence Nodal), City Manager, DMC and Commissioner logins and at the
 * counter (operator login).
 */
export function PrintLicenceButton({ application }: { application: TradeLicenseApplicationDetail["application"] }) {
  const [open, setOpen] = useState(false);
  // While the licence is open, everything else on the page is taken out of the print (so no blank pages follow it).
  useEffect(() => {
    if (!open) return;
    document.body.classList.add("printing-licence");
    return () => document.body.classList.remove("printing-licence");
  }, [open]);
  if (application.status !== "approved" || !application.license_number || !application.license_issued_on) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-md bg-[#7a1f1f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5e1717]"
      >
        <Printer className="h-4 w-4" /> Print Licence
      </button>
      {open &&
        createPortal(
          <div className="licence-print-root fixed inset-0 z-50 overflow-auto bg-slate-700/80 py-6 print:static print:overflow-visible print:bg-white print:py-0">
            <div className="no-print mx-auto mb-4 flex w-[210mm] max-w-full items-center justify-between gap-2 rounded-md bg-white px-4 py-2">
              <p className="text-sm text-slate-600">
                Licence <b className="font-mono">{application.license_number}</b> - prints on one A4 sheet (portrait). Keep Scale at 100% /
                &quot;Default&quot;.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#7a1f1f] px-3 py-1.5 text-sm font-semibold text-white"
                >
                  <Printer className="h-4 w-4" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700"
                >
                  <X className="h-4 w-4" /> Close
                </button>
              </div>
            </div>
            <LicenseCertificate d={toCertificate(application)} />
          </div>,
          document.body,
        )}
    </>
  );
}
