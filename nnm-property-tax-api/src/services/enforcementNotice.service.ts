import { pool } from "../config/db";
import { ApiError } from "../utils/ApiError";
import type { AttendanceRole, AttendanceTokenPayload } from "../types/attendance.types";
import { WARD_NO, signMediaLink, wardNo } from "./enforcementCommon.service";

/**
 * Printed notices of the two enforcement modules. A notice is generated as soon as a case is reported; it is issued in
 * the name of the City Manager (encroachment) or the APSWMO (mobile court) and printed two to an A4 sheet (each with a receiving strip) by the City Manager, the
 * Encroachment / Mobile Court Nodal or the field staff. The time given runs from when the notice is served.
 */

/** Permanent encroachment: days given to remove it (or produce ownership papers). */
export const PERMANENT_NOTICE_DAYS = 15;
/** Mobile court: time to rectify, chosen when the violation is recorded. */
export const MOBILE_COURT_RECTIFY_HOURS = [24, 72] as const;

/** Who may print the notices, and which module's notices each sees. */
const PRINT_ROLES: Record<string, Array<"encroachment" | "mobile_court">> = {
  city_manager: ["encroachment", "mobile_court"],
  enforcement_nodal: ["encroachment", "mobile_court"],
  encroachment_staff: ["encroachment"],
  mobile_court_staff: ["mobile_court"],
  apswmo: ["encroachment", "mobile_court"],
};
export const NOTICE_PRINT_ROLES = Object.keys(PRINT_ROLES) as AttendanceRole[];
/** Field staff print the notices of the cases they reported. */
const ownOnly = (role: string) => role === "encroachment_staff" || role === "mobile_court_staff";

const VIOLATION_HI: Record<string, string> = {
  "Littering / throwing waste in the open": "खुले में कचरा फेंकना",
  "Burning of waste": "कचरा जलाना",
  "Not segregating waste at source": "कचरे का स्रोत पर पृथक्करण न करना",
  "Dumping of construction & demolition debris": "निर्माण एवं विध्वंस का मलबा फेंकना",
  "Dumping waste in drains or water bodies": "नाले या जलाशय में कचरा फेंकना",
  "Bulk waste generator not complying": "थोक अपशिष्ट उत्पादक द्वारा नियमों का पालन न करना",
  "Unauthorised dumping / transport of waste": "कचरे का अनधिकृत निपटान / परिवहन",
  "Spitting / urinating in public": "सार्वजनिक स्थान पर थूकना / पेशाब करना",
  Other: "नियमों का उल्लंघन",
};

const periodHi = (hours: number) => (hours % 24 === 0 && hours > 24 ? `${hours / 24} दिनों` : `${hours} घंटे`);
const periodEn = (hours: number) => (hours % 24 === 0 && hours > 24 ? `${hours / 24} days` : `${hours} hours`);

/** The notice text (Hindi, a blank line, English) - kept short so that two notices fit on one A4 sheet. */
export function encroachmentNoticeText(kind: "temporary" | "permanent"): string {
  if (kind === "temporary") {
    return [
      "आपके द्वारा उपरोक्त स्थान पर सार्वजनिक सड़क/भूमि का अतिक्रमण किया गया है। सूचना प्राप्ति के 24 घंटे के भीतर इसे स्वयं हटा लें, अन्यथा नगर निगम द्वारा हटाया जाएगा, सामान जब्त किया जा सकता है तथा बिहार नगरपालिका अधिनियम, 2007 के अंतर्गत जुर्माना लगाया जाएगा।",
      "You have encroached on public road/land at the above place. Remove it yourself within 24 hours of receiving this notice, failing which the Nagar Nigam will remove it, goods may be seized and a fine imposed under the Bihar Municipal Act, 2007.",
    ].join("\n\n");
  }
  return [
    `आपके द्वारा उपरोक्त स्थान पर सार्वजनिक सड़क/भूमि पर निर्माण कर अतिक्रमण किया गया है। सूचना प्राप्ति के ${PERMANENT_NOTICE_DAYS} दिनों के भीतर इसे स्वयं हटा लें अथवा स्वामित्व के कागजात नगर निगम कार्यालय में प्रस्तुत करें, अन्यथा बिहार नगरपालिका अधिनियम, 2007 के अंतर्गत अतिक्रमण हटाया जाएगा तथा उसका व्यय एवं जुर्माना आपसे वसूला जाएगा।`,
    `You have encroached on public road/land at the above place by a construction. Remove it yourself, or produce your ownership papers at the Nagar Nigam office, within ${PERMANENT_NOTICE_DAYS} days of receiving this notice, failing which it will be removed under the Bihar Municipal Act, 2007 and the cost and a fine recovered from you.`,
  ].join("\n\n");
}

export function mobileCourtNoticeText(violationType: string, hours: number): string {
  const hi = VIOLATION_HI[violationType] ?? "नियमों का उल्लंघन";
  return [
    `आपके द्वारा उपरोक्त स्थान पर नियमों का उल्लंघन (${hi}) किया गया है। सूचना प्राप्ति के ${periodHi(hours)} के भीतर इसे बंद कर सुधार करें, अन्यथा बिहार नगरपालिका अधिनियम, 2007 एवं ठोस अपशिष्ट प्रबंधन उपविधि के अंतर्गत जुर्माना लगाया जाएगा।`,
    `You have violated the rules at the above place (${violationType}). Stop it and rectify within ${periodEn(hours)} of receiving this notice, failing which a fine will be imposed under the Bihar Municipal Act, 2007 and the solid waste management bye-laws.`,
  ].join("\n\n");
}

export interface PrintableNotice {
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
  /** Photo of the signed receiving strip (short-lived link). */
  receiptLink: string | null;
}

/**
 * The notices this login may print. show: "unprinted" (default) = not printed yet, "unserved" = printed or not but not
 * served, "served" = served (with the receiving strip; closed cases too), "all" = every notice of an open case.
 */
export async function listPrintableNotices(
  actor: AttendanceTokenPayload,
  filter: { show?: string; q?: string; ward?: string },
): Promise<PrintableNotice[]> {
  const modules = PRINT_ROLES[actor.role];
  if (!modules) throw new ApiError(403, "Your login cannot print enforcement notices.");
  const own = ownOnly(actor.role);
  const show = ["unprinted", "unserved", "served", "all"].includes(filter.show ?? "") ? filter.show! : "unprinted";
  const q = filter.q?.trim() ? `%${filter.q.trim()}%` : null;
  const out: PrintableNotice[] = [];
  if (modules.includes("encroachment")) {
    const { rows } = await pool.query(
      `SELECT 'encroachment' AS module, n.id::int AS "noticeId", c.id::int AS "caseId", c.case_no AS "caseNo", c.kind,
              c.encroacher_name AS name, c.encroacher_phone AS phone, c.location_text AS location, c.ward, c.description AS detail,
              NULL AS "detailHi", n.period_hours AS "periodHours", n.notice_text AS text, n.issued_at AS "generatedAt",
              n.served_at AS "servedAt", n.printed_count AS "printedCount", n.last_printed_at AS "lastPrintedAt", n.last_printed_by_name AS "lastPrintedBy",
              n.served_by_name AS "servedBy", n.proof_media_id AS "receiptMediaId"
         FROM encroachment_notices n JOIN encroachment_cases c ON c.id = n.case_id
        WHERE n.period_hours IS NOT NULL
          AND (CASE $1::text WHEN 'served' THEN n.served_at IS NOT NULL
                             WHEN 'unserved' THEN n.served_at IS NULL AND c.status NOT IN ('removed', 'closed', 'fine_imposed')
                             WHEN 'unprinted' THEN n.printed_count = 0 AND c.status NOT IN ('removed', 'closed', 'fine_imposed')
                             ELSE c.status NOT IN ('removed', 'closed', 'fine_imposed') END)
          AND ($2::text IS NULL OR c.created_by = $2)
          AND ($3::text IS NULL OR c.case_no ILIKE $3 OR c.encroacher_name ILIKE $3 OR c.encroacher_phone ILIKE $3 OR c.location_text ILIKE $3)
          AND ($4::text IS NULL OR ${WARD_NO("c")} = $4)
        ORDER BY n.id DESC LIMIT 400`,
      [show, own ? actor.username : null, q, wardNo(filter.ward)],
    );
    out.push(...rows.map(withReceipt));
  }
  if (modules.includes("mobile_court")) {
    const { rows } = await pool.query(
      `SELECT 'mobile_court' AS module, n.id::int AS "noticeId", c.id::int AS "caseId", c.case_no AS "caseNo", 'mobile_court' AS kind,
              c.violator_name AS name, c.violator_phone AS phone, c.location_text AS location, c.ward, c.violation_type AS detail,
              NULL AS "detailHi", n.rectify_hours AS "periodHours", n.notice_text AS text, n.issued_at AS "generatedAt",
              n.served_at AS "servedAt", n.printed_count AS "printedCount", n.last_printed_at AS "lastPrintedAt", n.last_printed_by_name AS "lastPrintedBy",
              n.served_by_name AS "servedBy", n.receipt_media_id AS "receiptMediaId"
         FROM mobile_court_notices n JOIN mobile_court_cases c ON c.id = n.case_id
        WHERE n.rectify_hours IS NOT NULL
          AND (CASE $1::text WHEN 'served' THEN n.served_at IS NOT NULL
                             WHEN 'unserved' THEN n.served_at IS NULL AND c.status NOT IN ('complied', 'fined', 'closed')
                             WHEN 'unprinted' THEN n.printed_count = 0 AND c.status NOT IN ('complied', 'fined', 'closed')
                             ELSE c.status NOT IN ('complied', 'fined', 'closed') END)
          AND ($2::text IS NULL OR c.created_by = $2)
          AND ($3::text IS NULL OR c.case_no ILIKE $3 OR c.violator_name ILIKE $3 OR c.violator_phone ILIKE $3 OR c.location_text ILIKE $3)
          AND ($4::text IS NULL OR ${WARD_NO("c")} = $4)
        ORDER BY n.id DESC LIMIT 400`,
      [show, own ? actor.username : null, q, wardNo(filter.ward)],
    );
    out.push(...rows.map((r) => withReceipt({ ...r, detailHi: VIOLATION_HI[r.detail] ?? null })));
  }
  const at = (n: PrintableNotice) => +new Date(show === "served" ? (n.servedAt ?? n.generatedAt) : n.generatedAt);
  return out.sort((a, b) => at(b) - at(a));
}

function withReceipt<T extends { receiptMediaId?: string | number | null }>(r: T) {
  const { receiptMediaId, ...rest } = r;
  return { ...rest, receiptLink: receiptMediaId ? signMediaLink(String(receiptMediaId)).path : null } as unknown as PrintableNotice;
}

/** Counts the notices as printed (who printed them last is kept on the notice). */
export async function markNoticesPrinted(actor: AttendanceTokenPayload, items: { module: string; noticeId: number }[]) {
  const modules = PRINT_ROLES[actor.role];
  if (!modules) throw new ApiError(403, "Your login cannot print enforcement notices.");
  const own = ownOnly(actor.role) ? actor.username : null;
  let printed = 0;
  for (const [module, table, cases] of [
    ["encroachment", "encroachment_notices", "encroachment_cases"],
    ["mobile_court", "mobile_court_notices", "mobile_court_cases"],
  ] as const) {
    const ids = items.filter((i) => i.module === module).map((i) => i.noticeId);
    if (!ids.length || !modules.includes(module)) continue;
    const { rowCount } = await pool.query(
      `UPDATE ${table} n SET printed_count = n.printed_count + 1, last_printed_at = now(), last_printed_by_name = $3
         FROM ${cases} c WHERE c.id = n.case_id AND n.id = ANY($1::bigint[]) AND ($2::text IS NULL OR c.created_by = $2)`,
      [ids, own, actor.displayName],
    );
    printed += rowCount ?? 0;
  }
  return { printed };
}

/** Red count for the dashboard card: notices not printed yet. */
export async function unprintedNoticeCount(actor: AttendanceTokenPayload) {
  const list = await listPrintableNotices(actor, { show: "unprinted" });
  return { count: list.length };
}
