import { fmtDate } from "@/components/enforcement/parts";

/** A notice generated when an encroachment / mobile court case was reported (GET /enforcement/notices). */
export interface EnforcementNotice {
  module: "encroachment" | "mobile_court";
  noticeId: number;
  caseId: number;
  caseNo: string;
  kind: "temporary" | "permanent" | "mobile_court";
  name: string;
  phone: string;
  location: string;
  ward: string | null;
  detail: string;
  detailHi: string | null;
  periodHours: number;
  text: string;
  generatedAt: string;
  servedAt: string | null;
  printedCount: number;
  lastPrintedAt: string | null;
  lastPrintedBy: string | null;
  servedBy: string | null;
  /** Photo of the signed receiving strip. */
  receiptLink: string | null;
}

export const noticeKey = (n: EnforcementNotice) => `${n.module}:${n.noticeId}`;
const short = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Two notices to an A4 sheet: each half is the notice and, below a cut line, its receiving strip. */
export function NoticeSheets({ notices }: { notices: EnforcementNotice[] }) {
  if (!notices.length) return null;
  const sheets: EnforcementNotice[][] = [];
  for (let i = 0; i < notices.length; i += 2) sheets.push(notices.slice(i, i + 2));
  return (
    <div className="printable-flow hidden print:block">
      <style>{`@page { size: A4 portrait; margin: 8mm; }`}</style>
      {sheets.map((pair, i) => (
        <div key={i} className="flex h-[280mm] flex-col" style={{ breakAfter: i < sheets.length - 1 ? "page" : "auto" }}>
          {pair.map((n, j) => (
            <div key={noticeKey(n)} className={`flex h-1/2 flex-col ${j === 0 ? "border-b border-dashed border-slate-500" : ""}`}>
              <Notice n={n} />
              <Strip n={n} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Notice({ n }: { n: EnforcementNotice }) {
  const [hi, en] = n.text.split("\n\n");
  const mc = n.kind === "mobile_court";
  return (
    <div className="flex-1 px-3 pt-3 text-[13px] leading-normal text-black">
      <div className="text-center">
        <p className="text-[17px] font-bold">मुंगेर नगर निगम / Munger Nagar Nigam</p>
        <p className="text-[14.5px] font-semibold underline">
          {mc ? "नियम उल्लंघन की सूचना / Notice of Violation" : "अतिक्रमण हटाने हेतु सूचना / Notice to Remove Encroachment"}
        </p>
      </div>
      <div className="mt-3 flex justify-between">
        <span>
          सूचना सं. / Notice No.: <b className="font-mono">{n.caseNo}</b>
        </span>
        <span>दिनांक / Date: {fmtDate(n.generatedAt)}</span>
      </div>
      <p>
        श्री/श्रीमती / To: <b>{n.name}</b>, मो. {n.phone}
      </p>
      <p>
        स्थान / Place: {short(n.location, 90)}
        {n.ward ? `, वार्ड / Ward ${n.ward}` : ""}
      </p>
      <p>
        {mc ? "उल्लंघन / Violation" : "अतिक्रमण / Encroachment"}:{" "}
        {mc ? `${n.detailHi ? `${n.detailHi} / ` : ""}${n.detail}` : short(n.detail, 110)}
      </p>
      <p className="mt-3">{hi}</p>
      <p className="mt-2">{en}</p>
      <div className="mt-12 text-right">
        {/* Encroachment: in the name of the City Manager; mobile court: in the name of the APSWMO. */}
        <p className="font-semibold">
          {mc ? "सहायक लोक स्वच्छता एवं अपशिष्ट प्रबंधन पदाधिकारी / APSWMO" : "नगर प्रबंधक (सिटी मैनेजर) / City Manager"}
        </p>
        <p>मुंगेर नगर निगम / Munger Nagar Nigam</p>
      </div>
    </div>
  );
}

function Strip({ n }: { n: EnforcementNotice }) {
  return (
    <div className="mx-2 mb-2 mt-1 border-t border-dashed border-slate-500 pt-1.5 text-[12px] leading-loose text-black">
      <p>
        ✂ <b>पावती / Receipt</b> - सूचना सं. / Notice No. <b className="font-mono">{n.caseNo}</b> · {n.name}
        {n.ward ? ` · Ward ${n.ward}` : ""}
      </p>
      <p>सूचना प्राप्त की / Notice received on: ____________ &nbsp; हस्ताक्षर / Signature: ____________________</p>
      <p>तामील कर्ता / Served by (name &amp; signature): ______________________ &nbsp; (मना करने पर / if refused: फोटो / photo ☐)</p>
    </div>
  );
}
