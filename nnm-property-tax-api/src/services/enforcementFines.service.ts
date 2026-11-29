import { pool } from "../config/db";
import { ApiError } from "../utils/ApiError";
import type { AttendanceTokenPayload } from "../types/attendance.types";
import { ALL_MODULE_ROLES, wardNo } from "./enforcementCommon.service";

/**
 * Register of every fine of the two enforcement modules - imposed and collected (POS transaction reference) - for
 * everyone in the workflow. Field staff see the fines of the cases they reported.
 */
export async function listFines(
  actor: AttendanceTokenPayload,
  f: { module?: string; status?: string; kind?: string; from?: string; to?: string; q?: string; ward?: string },
) {
  const modules = (["encroachment", "mobile_court"] as const).filter((m) => ALL_MODULE_ROLES[m].includes(actor.role));
  if (!modules.length) throw new ApiError(403, "Not authorized for this action.");
  const where: string[] = ["f.module = ANY($1::text[])"];
  const params: unknown[] = [f.module && (modules as readonly string[]).includes(f.module) ? [f.module] : modules];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    where.push(sql.replace("?", `$${params.length}`));
  };
  if (f.status === "paid" || f.status === "unpaid") add("f.status = ?", f.status);
  if (f.kind === "instant" || f.kind === "after_notice") add("f.fine_kind = ?", f.kind);
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) add("(f.imposed_at AT TIME ZONE 'Asia/Kolkata')::date >= ?::date", f.from);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) add("(f.imposed_at AT TIME ZONE 'Asia/Kolkata')::date <= ?::date", f.to);
  if (f.q?.trim())
    add(
      "(f.fine_no ILIKE ? OR f.payer_name ILIKE $X OR f.payer_phone ILIKE $X OR f.pos_txn_ref ILIKE $X OR COALESCE(e.case_no, m.case_no) ILIKE $X)",
      `%${f.q.trim()}%`,
    );
  if (wardNo(f.ward)) add("NULLIF(ltrim(substring(COALESCE(e.ward, m.ward) from '[0-9]+'), '0'), '') = ?", wardNo(f.ward));
  if (actor.role === "encroachment_staff" || actor.role === "mobile_court_staff")
    add("COALESCE(e.created_by, m.created_by) = ?", actor.username);
  const sqlWhere = where.join(" AND ").replace(/\$X/g, `$${params.length}`);
  const from = `FROM enforcement_fines f
    LEFT JOIN encroachment_cases e ON e.id = f.encroachment_case_id
    LEFT JOIN mobile_court_cases m ON m.id = f.mobile_court_case_id
   WHERE ${sqlWhere}`;
  const [rows, totals] = await Promise.all([
    pool.query(
      `SELECT f.id::int, f.fine_no, f.module, f.fine_kind, COALESCE(f.encroachment_case_id, f.mobile_court_case_id)::int AS case_id,
              COALESCE(e.case_no, m.case_no) AS case_no, f.payer_name, f.payer_phone, f.violation_type, f.amount::float AS amount,
              f.legal_basis, f.imposed_by_name, f.imposed_at, f.status, f.pos_txn_ref, f.paid_at, f.payment_recorded_by,
              COALESCE(e.ward, m.ward) AS ward
         ${from} ORDER BY f.imposed_at DESC LIMIT 1000`,
      params,
    ),
    pool.query(
      `SELECT count(*)::int AS imposed, COALESCE(sum(f.amount), 0)::float AS imposed_amount,
              count(*) FILTER (WHERE f.status = 'paid')::int AS paid, COALESCE(sum(f.amount) FILTER (WHERE f.status = 'paid'), 0)::float AS paid_amount,
              count(*) FILTER (WHERE f.status = 'unpaid')::int AS unpaid, COALESCE(sum(f.amount) FILTER (WHERE f.status = 'unpaid'), 0)::float AS unpaid_amount,
              count(*) FILTER (WHERE f.fine_kind = 'instant')::int AS instant, count(*) FILTER (WHERE f.fine_kind = 'after_notice')::int AS after_notice
         ${from}`,
      params,
    ),
  ]);
  return { fines: rows.rows, totals: totals.rows[0], modules };
}
