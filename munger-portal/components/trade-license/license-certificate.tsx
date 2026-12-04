import { BUSINESS_CATEGORIES } from "@/lib/trade-license-api";

// The printed trade licence (A4, portrait), issued at the City Manager's approval (the issuing authority).

export interface LicenseCertificateData {
  licenseNumber: string | null;
  applicationNumber: string;
  applicationType: "new" | "renewal";
  turnoverBracket: "upto_10L" | "above_10L" | null;
  applicantName: string;
  relationType: string | null;
  relationName: string | null;
  entityName: string;
  entityNameHindi: string | null;
  entityType: string | null;
  businessCategory: string | null;
  typeOfBusiness: string | null;
  address: string;
  holdingNo: string | null;
  areaSqft: string | number | null;
  areaOwnership: "self_owned" | "rented" | null;
  houseownerName: string | null;
  nnmShopNo: string | null;
  mobile: string | null;
  panNumber: string | null;
  gstNumber: string | null;
  issuedOn: string | null; // YYYY-MM-DD
  validTill: string | null;
  durationYears: number | null;
  /** The owner's passport-size photo, when one is on file; otherwise the box is left to paste one. */
  ownerPhotoUrl?: string | null;
  /** Renewals already done (printed in the renewal table; the rest of its rows are left to fill by hand). */
  renewals?: { receiptNo: string; receiptDate: string; renewalFee: number; lateFee: number; validFrom: string; validTo: string }[];
  /** Demo / specimen copy: a watermark across the page. */
  specimen?: boolean;
}

const ENTITY_LABELS: Record<string, string> = {
  fully_owned: "Proprietorship / स्वामित्व",
  partnership: "Partnership / साझेदारी",
  pvt_limited: "Private Limited / प्राइवेट लिमिटेड",
  public_ltd: "Public Limited / पब्लिक लिमिटेड",
};

function fmtDate(d: string | null): string {
  if (!d) return "-";
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return new Date(y!, m! - 1, day).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function Row({ hi, en, children }: { hi: string; en: string; children: React.ReactNode }) {
  return (
    <tr className="align-top">
      <th className="w-[36%] border border-slate-400 bg-slate-50 px-2 py-[3px] text-left text-[10.5px] font-normal leading-snug">
        <span className="text-slate-600">{hi}</span> / <span className="font-semibold text-slate-800">{en}</span>
      </th>
      <td className="border border-slate-400 px-2 py-[3px] text-[12px] leading-snug text-slate-900">{children}</td>
    </tr>
  );
}

export function LicenseCertificate({ d }: { d: LicenseCertificateData }) {
  const category = BUSINESS_CATEGORIES.find((c) => c.value === d.businessCategory)?.label ?? d.businessCategory;
  const series =
    d.turnoverBracket === "above_10L"
      ? "वार्षिक कारोबार ₹10 लाख से अधिक / Annual turnover above ₹10 lakh"
      : "वार्षिक कारोबार ₹10 लाख तक / Annual turnover up to ₹10 lakh";
  const relation = d.relationName ? `${d.relationType ?? ""} ${d.relationName}`.trim() : null;

  return (
    <div
      className="licence-page printable-flow relative mx-auto box-border bg-white text-slate-900"
      style={{ width: "210mm", height: "297mm", padding: "7mm", overflow: "hidden" }}
    >
      {d.specimen && (
        <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
          <span className="rotate-[-35deg] select-none text-[110px] font-black tracking-widest text-red-600/10">SPECIMEN</span>
        </div>
      )}
      <div className="relative flex h-full flex-col border-[3px] border-double border-[#7a1f1f] px-[6mm] py-[5mm]">
        {/* Header */}
        <header className="flex items-center gap-4 border-b-2 border-[#7a1f1f] pb-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- printed page */}
          <img
            src={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/logo.png`}
            alt="Nagar Nigam Munger"
            className="h-[19mm] w-[19mm] object-contain"
          />
          <div className="flex-1 text-center">
            <p className="text-[22px] font-bold leading-tight text-[#7a1f1f]">नगर निगम, मुंगेर</p>
            <p className="text-[15px] font-bold uppercase leading-tight tracking-wide text-[#7a1f1f]">Munger Municipal Corporation</p>
            <p className="mt-0.5 text-[10.5px] text-slate-600">Bihar · बिहार</p>
          </div>
          <div className="w-[19mm]" />
        </header>

        <div className="mt-2 text-center">
          <p className="inline-block rounded border-2 border-[#7a1f1f] px-5 py-1 text-[19px] font-bold tracking-wide text-[#7a1f1f]">
            व्यापार अनुज्ञप्ति / TRADE LICENCE
          </p>
          <p className="mt-1 text-[11px] text-slate-600">
            बिहार नगरपालिका अधिनियम, 2007 के अंतर्गत · Issued under the Bihar Municipal Act, 2007
          </p>
        </div>

        {/* Number strip */}
        <div className="mt-2 grid grid-cols-3 items-stretch gap-0 border border-slate-400 text-center">
          <div className="border-r border-slate-400 px-2 py-1.5">
            <p className="text-[10.5px] text-slate-600">अनुज्ञप्ति संख्या / Licence No.</p>
            <p className="font-mono text-[20px] font-bold tracking-wider text-[#7a1f1f]">{d.licenseNumber ?? "—"}</p>
          </div>
          <div className="border-r border-slate-400 px-2 py-1.5">
            <p className="text-[10.5px] text-slate-600">आवेदन संख्या / Application No.</p>
            <p className="font-mono text-[13.5px] font-semibold">{d.applicationNumber}</p>
            <p className="text-[10.5px] text-slate-600">{d.applicationType === "renewal" ? "नवीकरण / Renewal" : "नया / New"}</p>
          </div>
          <div className="px-2 py-1.5">
            <p className="text-[10.5px] text-slate-600">श्रेणी / Category</p>
            <p className="text-[11.5px] font-semibold leading-snug">{series}</p>
          </div>
        </div>

        <p className="mt-2 text-[11px] leading-snug">
          नीचे वर्णित व्यक्ति / प्रतिष्ठान को उल्लिखित परिसर में निम्नलिखित व्यापार करने हेतु अनुज्ञप्ति प्रदान की जाती है।
          <br />
          <span className="text-slate-700">
            Licence is hereby granted to the person / establishment below to carry on the trade stated, at the premises stated.
          </span>
        </p>

        {/* Details, with the owner's photo */}
        <div className="mt-2 flex items-start gap-3">
          <table className="w-full flex-1 border-collapse">
            <tbody>
              <Row hi="अनुज्ञप्तिधारी का नाम" en="Name of licensee">
                <b>{d.applicantName}</b>
                {relation && <span className="text-slate-700"> ({relation})</span>}
              </Row>
              <Row hi="प्रतिष्ठान का नाम" en="Name of establishment">
                <b>{d.entityName}</b>
                {d.entityNameHindi && <span> · {d.entityNameHindi}</span>}
              </Row>
              {d.entityType && (
                <Row hi="प्रतिष्ठान का प्रकार" en="Type of establishment">
                  {ENTITY_LABELS[d.entityType] ?? d.entityType}
                </Row>
              )}
              <Row hi="व्यापार का स्वरूप" en="Nature of trade">
                {d.typeOfBusiness || "-"}
                {category && <span className="block text-[11.5px] text-slate-600">{category}</span>}
              </Row>
              <Row hi="व्यापार परिसर का पता" en="Address of premises">
                {d.address}
              </Row>
              <Row hi="होल्डिंग संख्या / क्षेत्रफल" en="Holding No. / Commercial area">
                {d.holdingNo || "-"}
                {d.areaSqft ? ` · ${Number(d.areaSqft).toLocaleString("en-IN")} sq ft` : ""}
              </Row>
              <Row hi="परिसर का स्वामित्व" en="Premises">
                {d.nnmShopNo
                  ? `नगर निगम दुकान / Nagar Nigam shop No. ${d.nnmShopNo}`
                  : d.areaOwnership === "rented"
                    ? `किराये पर / Rented${d.houseownerName ? ` - owner: ${d.houseownerName}` : ""}`
                    : d.areaOwnership === "self_owned"
                      ? "स्वयं का / Self owned"
                      : "-"}
              </Row>
              {(d.panNumber || d.gstNumber) && (
                <Row hi="पैन / जीएसटी" en="PAN / GSTIN">
                  {[d.panNumber, d.gstNumber].filter(Boolean).join(" · ")}
                </Row>
              )}
              {d.mobile && (
                <Row hi="मोबाइल" en="Mobile">
                  {d.mobile}
                </Row>
              )}
            </tbody>
          </table>
          <div className="flex h-[45mm] w-[35mm] shrink-0 items-center justify-center overflow-hidden border border-slate-500 bg-white text-center">
            {d.ownerPhotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- printed page
              <img src={d.ownerPhotoUrl} alt="Owner" className="h-full w-full object-cover" />
            ) : (
              <span className="px-1.5 text-[9.5px] leading-snug text-slate-500">
                स्वामी का पासपोर्ट आकार का फोटो चिपकाएँ
                <br />
                <br />
                Paste passport size photograph of the owner
              </span>
            )}
          </div>
        </div>

        {/* Validity */}
        <div className="mt-2 grid grid-cols-3 border border-[#7a1f1f] text-center">
          <div className="border-r border-[#7a1f1f] px-2 py-1.5">
            <p className="text-[10.5px] text-slate-600">निर्गत तिथि / Date of issue</p>
            <p className="text-[14px] font-semibold">{fmtDate(d.issuedOn)}</p>
          </div>
          <div className="border-r border-[#7a1f1f] px-2 py-1.5">
            <p className="text-[10.5px] text-slate-600">वैध अवधि / Valid for</p>
            <p className="text-[14px] font-semibold">
              {d.durationYears ?? 1} वर्ष / year{(d.durationYears ?? 1) > 1 ? "s" : ""}
            </p>
          </div>
          <div className="px-2 py-1.5">
            <p className="text-[10.5px] text-slate-600">वैध तिथि तक / Valid till</p>
            <p className="text-[14px] font-bold text-[#7a1f1f]">{fmtDate(d.validTill)}</p>
          </div>
        </div>

        <p className="mt-2 text-[11.5px]">
          अनुज्ञप्ति शुल्क / Licence fee paid: ₹ ____________ &nbsp; रसीद सं. / Receipt No. ______________ &nbsp; दिनांक / Date ____________
        </p>

        {/* Conditions */}
        <div className="mt-1.5 text-[10px] leading-snug">
          <p className="mb-1 font-semibold">शर्तें / Conditions</p>
          <ol className="ml-4 list-decimal space-y-0.5">
            <li>यह अनुज्ञप्ति व्यापार परिसर में प्रमुख स्थान पर प्रदर्शित करें। · Display this licence prominently at the premises.</li>
            <li>
              यह केवल ऊपर लिखे व्यापार एवं परिसर के लिए वैध है तथा हस्तांतरणीय नहीं है। · Valid only for the trade and premises stated; not
              transferable.
            </li>
            <li>
              अवधि समाप्ति से पहले नवीकरण कराएँ; बिना वैध अनुज्ञप्ति व्यापार दंडनीय है। · Renew before expiry; trading without a valid licence is
              liable to penalty.
            </li>
            <li>
              सड़क / फुटपाथ पर अतिक्रमण न करें; स्वच्छता, अग्नि सुरक्षा एवं नगर निगम उपविधियों का पालन करें। · Do not encroach on the road or footpath;
              follow sanitation, fire safety and municipal bye-laws.
            </li>
            <li>
              शर्तों के उल्लंघन पर अनुज्ञप्ति निलंबित / रद्द की जा सकती है। · The licence may be suspended or cancelled for breach of these conditions.
            </li>
          </ol>
        </div>

        {/* Signature */}
        <div className="mt-auto flex items-end justify-between pt-1">
          <div className="flex h-[18mm] w-[18mm] items-center justify-center rounded-full border border-dashed border-slate-400 text-center text-[9.5px] text-slate-400">
            कार्यालय मुहर
            <br />
            Office seal
          </div>
          <div className="text-center text-[11.5px]">
            <div className="mb-1 h-[9mm]" />
            <p className="border-t border-slate-700 pt-1 font-semibold">नगर प्रबंधक (सिटी मैनेजर) / City Manager</p>
            <p className="text-[10.5px] text-slate-600">अनुज्ञापन प्राधिकारी / Licensing Authority</p>
            <p>नगर निगम, मुंगेर / Munger Municipal Corporation</p>
          </div>
        </div>

        {/* Renewals */}
        <div className="mt-2">
          <p className="mb-1 text-[11px] font-semibold">अनुज्ञप्ति नवीकरण विवरण / Licence renewal details</p>
          <table className="w-full border-collapse text-center text-[9.5px] leading-tight">
            <thead>
              <tr className="bg-slate-50">
                {[
                  ["क्र.", "S. No."],
                  ["रसीद सं.", "Receipt No."],
                  ["रसीद तिथि", "Receipt date"],
                  ["नवीकरण शुल्क", "Renewal fee (₹)"],
                  ["विलंब शुल्क", "Late fee (₹)"],
                  ["कुल शुल्क", "Total fee (₹)"],
                  ["वैधता से", "Valid from"],
                  ["वैधता तक", "Valid to"],
                  ["हस्ताक्षर", "Signature"],
                ].map(([hi, en]) => (
                  <th key={en} className="border border-slate-400 px-1 py-0.5 font-normal">
                    <span className="block text-slate-600">{hi}</span>
                    <span className="block font-semibold text-slate-800">{en}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: Math.max(4, d.renewals?.length ?? 0) }, (_, i) => {
                const r = d.renewals?.[i];
                return (
                  <tr key={i} className="h-[6mm]">
                    <td className="border border-slate-400">{i + 1}</td>
                    <td className="border border-slate-400 font-mono">{r?.receiptNo ?? ""}</td>
                    <td className="border border-slate-400">{r ? fmtDate(r.receiptDate) : ""}</td>
                    <td className="border border-slate-400">{r ? r.renewalFee.toLocaleString("en-IN") : ""}</td>
                    <td className="border border-slate-400">{r ? r.lateFee.toLocaleString("en-IN") : ""}</td>
                    <td className="border border-slate-400 font-semibold">{r ? (r.renewalFee + r.lateFee).toLocaleString("en-IN") : ""}</td>
                    <td className="border border-slate-400">{r ? fmtDate(r.validFrom) : ""}</td>
                    <td className="border border-slate-400">{r ? fmtDate(r.validTo) : ""}</td>
                    <td className="w-[22mm] border border-slate-400" />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="mt-1.5 border-t border-slate-300 pt-1 text-center text-[9px] text-slate-500">
          नगर निगम, मुंगेर पोर्टल से जारी · Issued through the Nagar Nigam Munger portal · {d.licenseNumber ?? d.applicationNumber}
        </p>
      </div>
    </div>
  );
}
